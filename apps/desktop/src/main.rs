//! Trial of Folio as a desktop app: the same Folio as on the website, with its files and engines on the computer.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod site;

use std::collections::HashMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

const LARGEST: u64 = 150 * 1024 * 1024;

struct Folio {
    started: Instant,
    /// Files the person chose in the system's own window. Nothing else can be read.
    chosen: Mutex<HashMap<u32, PathBuf>>,
    /// Set only by the environment, for the test on GitHub's machines: results go into this folder and no window waits for a person.
    test: Option<PathBuf>,
}

#[derive(serde::Serialize)]
struct Chosen {
    id: u32,
    name: String,
    size: u64,
}

#[tauri::command]
async fn choose(app: AppHandle, folio: State<'_, Folio>) -> Result<Vec<Chosen>, String> {
    let picked = app.dialog().file().blocking_pick_files().unwrap_or_default();
    let mut list = Vec::new();
    for file in picked {
        let path = file.into_path().map_err(|e| e.to_string())?;
        let info = std::fs::metadata(&path).map_err(|e| e.to_string())?;
        if !info.is_file() || info.len() > LARGEST {
            return Err("Files can be up to 150 MB.".into());
        }
        let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let mut chosen = folio.chosen.lock().unwrap();
        let id = chosen.len() as u32 + 1;
        chosen.insert(id, path);
        list.push(Chosen { id, name, size: info.len() });
    }
    Ok(list)
}

#[tauri::command]
async fn read(folio: State<'_, Folio>, id: u32) -> Result<Response, String> {
    let path = folio.chosen.lock().unwrap().get(&id).cloned().ok_or("Choose the file again.")?;
    std::fs::read(path).map(Response::new).map_err(|e| e.to_string())
}

fn body(request: &Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        // Where the webview can't pass bytes directly, Tauri sends them as a list of numbers.
        InvokeBody::Json(value) => serde_json::from_value(value.clone()).map_err(|_| "Nothing to save.".into()),
    }
}

/// Only the last part of a suggested name counts, and nothing that a system treats specially.
fn plain_name(name: &str) -> String {
    let last = name.rsplit(['/', '\\']).next().unwrap_or("");
    let clean: String = last.chars().map(|c| if c.is_control() || "<>:\"|?*".contains(c) { '-' } else { c }).collect();
    let clean = clean.trim_matches(['.', ' ']).to_string();
    if clean.is_empty() { "Document".into() } else { clean }
}

#[tauri::command]
async fn save(app: AppHandle, folio: State<'_, Folio>, request: Request<'_>) -> Result<bool, String> {
    let name = request.headers().get("name").and_then(|v| v.to_str().ok()).unwrap_or("");
    let name = plain_name(&decode_name(name));
    let data = body(&request)?;
    let target = match &folio.test {
        Some(folder) => Some(folder.join(name)),
        None => app.dialog().file().set_file_name(name).blocking_save_file().and_then(|f| f.into_path().ok()),
    };
    let Some(target) = target else { return Ok(false) };
    // First a new file beside it, then the change of names: a full disk never leaves half a document.
    let mut part = target.clone().into_os_string();
    part.push(".part");
    let done = std::fs::File::create(&part).and_then(|mut f| f.write_all(&data).and_then(|_| f.sync_all())).and_then(|_| std::fs::rename(&part, &target));
    if done.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    done.map(|_| true).map_err(|e| e.to_string())
}

/// Header values are plain ASCII, so the page sends the name as hexadecimal UTF-8.
fn decode_name(hex: &str) -> String {
    let bytes: Option<Vec<u8>> = hex.as_bytes().chunks(2).map(|p| std::str::from_utf8(p).ok().and_then(|s| u8::from_str_radix(s, 16).ok())).collect();
    bytes.and_then(|b| String::from_utf8(b).ok()).unwrap_or_default()
}

/// How fast do documents travel between the window and the app? Gives back what it gets.
#[tauri::command]
async fn echo(request: Request<'_>) -> Result<Response, String> {
    let raw = matches!(request.body(), InvokeBody::Raw(_));
    let mut data = body(&request)?;
    data.push(raw as u8);
    Ok(Response::new(data))
}

#[tauri::command]
fn trial(folio: State<'_, Folio>) -> serde_json::Value {
    serde_json::json!({ "test": folio.test.is_some(), "again": folio.test.as_ref().is_some_and(|d| d.join("first.json").exists()),
        "started": folio.started.elapsed().as_millis() as u64, "system": std::env::consts::OS, "chip": std::env::consts::ARCH })
}

#[tauri::command]
fn step(folio: State<'_, Folio>, text: String) {
    note(&folio, &text);
}

fn note(folio: &Folio, text: &str) {
    if let Some(folder) = &folio.test {
        if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(folder.join("steps.txt")) {
            let _ = writeln!(file, "{:.1} s  {}", folio.started.elapsed().as_secs_f32(), text.replace(['\r', '\n'], " "));
        }
    }
}

#[tauri::command]
fn finish(app: AppHandle, folio: State<'_, Folio>, name: String, result: serde_json::Value) {
    if let (Some(folder), true) = (&folio.test, ["first", "second"].contains(&name.as_str())) {
        let _ = std::fs::write(folder.join(format!("{name}.json")), serde_json::to_vec_pretty(&result).unwrap_or_default());
        app.exit(0);
    }
}

/// Is the system's key store usable, and does it still know a value after a restart?
#[tauri::command]
async fn secret(value: Option<String>) -> Result<Option<String>, String> {
    #[cfg(any(windows, target_os = "macos"))]
    {
        let entry = keyring::Entry::new("dev.folio.trial", "trial").map_err(|e| e.to_string())?;
        if let Some(value) = value {
            entry.set_password(&value).map_err(|e| e.to_string())?;
        }
        return match entry.get_password() {
            Ok(value) => Ok(Some(value)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        };
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = value;
        Err("Not tried on this system".into())
    }
}

fn main() {
    let folio = Folio { started: Instant::now(), chosen: Mutex::default(), test: std::env::var_os("FOLIO_TRIAL_TEST").map(PathBuf::from).filter(|p| p.is_dir()) };
    let site = Arc::new(Mutex::new(None::<Arc<site::Site>>));
    let shared = site.clone();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(folio)
        .invoke_handler(tauri::generate_handler![choose, read, save, trial, step, finish, secret, echo])
        // The same files at Tauri's own kind of address, only to compare what the system allows there.
        .register_uri_scheme_protocol("folio", move |_, request| {
            let found = shared.lock().unwrap().clone().and_then(|s| s.answer(request.uri().path()));
            let (status, headers, body) = found.map(|(h, b)| (200, h, b)).unwrap_or((404, Vec::new(), Vec::new()));
            let mut answer = tauri::http::Response::builder().status(status);
            for (name, value) in headers {
                answer = answer.header(name, value);
            }
            answer.body(body).unwrap()
        })
        .setup(move |app| {
            let started = app.path().resource_dir().map_err(|e| e.to_string()).and_then(|folder| {
                let files = Arc::new(site::Site::open(&folder.join("site")).map_err(|e| format!("Folio's files are not complete ({e})."))?);
                site::serve(files.clone()).map_err(|_| "Folio is already open, or another program uses its address. Close it and start Folio again.".to_string())?;
                Ok(files)
            });
            let handle = app.handle().clone();
            let files = match started {
                Ok(files) => files,
                Err(text) => {
                    note(&app.state::<Folio>(), &text);
                    if app.state::<Folio>().test.is_some() {
                        std::process::exit(2);
                    }
                    app.dialog().message(text).title("Folio").kind(MessageDialogKind::Error).show(move |_| handle.exit(1));
                    return Ok(());
                }
            };
            *site.lock().unwrap() = Some(files);
            let home = format!("http://127.0.0.1:{}/", site::PORT);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(format!("{home}workspace/").parse()?))
                .title("Folio Trial")
                .inner_size(1280.0, 860.0)
                .min_inner_size(360.0, 520.0)
                .disable_drag_drop_handler() // Folio's own drop areas take the files.
                .on_navigation(move |url| url.as_str().starts_with(&home) || matches!(url.scheme(), "blob" | "about"))
                .build()?;
            if app.state::<Folio>().test.is_some() {
                let address = if cfg!(windows) { "http://folio.localhost/workspace/trial-probe.html" } else { "folio://localhost/workspace/trial-probe.html" };
                WebviewWindowBuilder::new(app, "probe", WebviewUrl::CustomProtocol(address.parse()?))
                    .inner_size(300.0, 200.0)
                    .on_document_title_changed(|window, title| {
                        note(&window.state::<Folio>(), &format!("Tauri's own address: {title}"));
                    })
                    .build()?;
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(600));
                    note(&handle.state::<Folio>(), "Stopped after 10 minutes");
                    handle.exit(3);
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Folio could not start");
}

#[cfg(test)]
mod tests {
    #[test]
    fn names_stay_in_their_folder() {
        for (given, wanted) in [("../../a.pdf", "a.pdf"), ("C:\\x\\b.pdf", "b.pdf"), ("..", "Document"), ("", "Document"), ("a:b?.pdf", "a-b-.pdf"), ("Prüfung বাংলা.pdf", "Prüfung বাংলা.pdf")] {
            assert_eq!(super::plain_name(given), wanted);
        }
        assert_eq!(super::decode_name("c3bc2e706466"), "ü.pdf");
        assert_eq!(super::decode_name("zz"), "");
    }
}
