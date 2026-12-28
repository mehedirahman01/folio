//! Trial of Folio as a desktop app: the same Folio as on the website, with its files and engines on the computer.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod files;
mod folder;
mod outside;
mod site;

use files::{Files, Opened, Written, LARGEST};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

struct Folio {
    started: Instant,
    /// Since when the page has owed an answer to the question whether Folio may close.
    asked: Mutex<Option<Instant>>,
    google: outside::Google,
    /// Set only by the environment, for the test on GitHub's machines: results go into this folder and no window waits for a person.
    test: Option<PathBuf>,
}

#[tauri::command]
async fn choose(app: AppHandle, files: State<'_, Files>) -> Result<Vec<Opened>, String> {
    let picked = app.dialog().file().blocking_pick_files().unwrap_or_default();
    picked.into_iter().map(|file| files.add(&file.into_path().map_err(|e| e.to_string())?)).collect()
}

/// Files opened from Finder or Explorer that the page hasn't taken yet, and what is wrong with the others.
#[tauri::command]
async fn arrived(files: State<'_, Files>) -> Result<(Vec<Opened>, Vec<String>), String> {
    Ok(files.waiting())
}

#[tauri::command]
async fn read(files: State<'_, Files>, id: u32) -> Result<Response, String> {
    files.read(id).map(Response::new)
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

fn header<'a>(request: &'a Request<'_>, name: &str) -> &'a str {
    request.headers().get(name).and_then(|v| v.to_str().ok()).unwrap_or("")
}

/// "Save a copy": the person picks the place. Gives back the number of the new file, or nothing if they changed their mind.
#[tauri::command]
async fn save(app: AppHandle, folio: State<'_, Folio>, files: State<'_, Files>, request: Request<'_>) -> Result<Option<u32>, String> {
    let name = plain_name(&decode_name(header(&request, "name")));
    let data = body(&request)?;
    let target = match &folio.test {
        Some(folder) => Some(folder.join(name)),
        None => app.dialog().file().set_file_name(name).blocking_save_file().and_then(|f| f.into_path().ok()),
    };
    target.map(|path| files.write_new(&path, &data)).transpose()
}

/// Saves a document to where it was opened from.
#[tauri::command]
async fn update(files: State<'_, Files>, request: Request<'_>) -> Result<Written, String> {
    let id = header(&request, "id").parse().map_err(|_| "Choose the file again.")?;
    let data = body(&request)?;
    if data.is_empty() || data.len() as u64 > LARGEST {
        return Err("Nothing was saved.".into());
    }
    files.write(id, &data, header(&request, "over") == "yes")
}

/// The page's answer to "close": now, because nothing would be lost, or not yet, because it is saving or asking the person.
#[tauri::command]
fn leave(app: AppHandle, folio: State<'_, Folio>, now: bool) {
    *folio.asked.lock().unwrap() = None;
    if now {
        app.exit(0);
    }
}

/// What lies in the chosen folder, or nothing if there is none.
#[tauri::command]
async fn folder(files: State<'_, Files>) -> Result<Option<folder::Inside>, String> {
    files.inside()
}

/// The person picks the folder in the system's own window; the page can't name one.
#[tauri::command]
async fn folder_choose(app: AppHandle, folio: State<'_, Folio>, files: State<'_, Files>) -> Result<bool, String> {
    let picked = match &folio.test {
        Some(folder) => Some(folder.join("Folio")),
        None => app.dialog().file().blocking_pick_folder().and_then(|f| f.into_path().ok()),
    };
    let Some(chosen) = picked else { return Ok(false) };
    let forbidden: Vec<_> = [app.path().app_data_dir(), app.path().home_dir(), app.path().resource_dir()].into_iter().flatten().collect();
    files.use_folder(Some(&chosen), &forbidden).map(|_| true)
}

#[tauri::command]
async fn folder_leave(files: State<'_, Files>) -> Result<(), String> {
    files.use_folder(None, &[])
}

#[tauri::command]
async fn folder_new(files: State<'_, Files>, request: Request<'_>) -> Result<u32, String> {
    let data = body(&request)?;
    if data.is_empty() || data.len() as u64 > LARGEST {
        return Err("Nothing was saved.".into());
    }
    files.put_inside(&decode_name(header(&request, "name")), &data)
}

#[tauri::command]
async fn folder_move(files: State<'_, Files>, id: u32, path: String) -> Result<(), String> {
    files.move_inside(id, &path)
}

#[tauri::command]
async fn folder_away(files: State<'_, Files>, id: u32) -> Result<(), String> {
    files.away_inside(id)
}

/// The system's own print window, for the pages desktop.js has laid out. A Mac's web view has no print function of its own.
#[tauri::command]
fn print(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

/// Google's answer to a question of this window, once.
#[tauri::command]
fn returned(folio: State<'_, Folio>) -> Option<String> {
    folio.google.take()
}

/// Tells the page what was chosen in a menu. Only these fixed words, never anything from outside.
fn tell(app: &AppHandle, what: &'static str) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.eval(format!("window.desktopMenu?.('{what}')"));
    }
}

/// The page is asked first, because it may hold unsaved work. Only a page that has given no answer at all for 5 seconds is closed at the next try.
fn ask_to_close(app: &AppHandle) -> bool {
    let folio = app.state::<Folio>();
    let mut asked = folio.asked.lock().unwrap();
    if folio.test.is_some() || asked.is_some_and(|since| since.elapsed() > Duration::from_secs(5)) {
        return true;
    }
    asked.get_or_insert_with(Instant::now);
    drop(asked);
    tell(app, "close");
    false
}

fn to_front(app: &AppHandle, what: &'static str) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    tell(app, what);
}

const MENU: [(&str, &str, Option<&str>); 10] = [
    ("open", "Open…", Some("CmdOrCtrl+O")),
    ("save", "Save", Some("CmdOrCtrl+S")),
    ("copy", "Save a Copy…", Some("CmdOrCtrl+Shift+S")),
    ("print", "Print…", Some("CmdOrCtrl+P")),
    ("folder", "Folio Folder…", None),
    ("home", "Home", Some("CmdOrCtrl+1")),
    ("library", "Files", Some("CmdOrCtrl+2")),
    ("tools", "Tools", Some("CmdOrCtrl+3")),
    ("about", "About Folio", None),
    ("quit", "Quit Folio", Some("CmdOrCtrl+Q")),
];

fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let item = |id: &str| {
        let (id, text, keys) = MENU.iter().find(|m| m.0 == id).expect("a known entry");
        MenuItem::with_id(app, *id, *text, true, *keys)
    };
    let line = || PredefinedMenuItem::separator(app);
    let file = Submenu::with_items(app, "File", true, &[&item("open")?, &line()?, &item("save")?, &item("copy")?, &line()?, &item("print")?, &line()?, &item("folder")?])?;
    let view = Submenu::with_items(app, "View", true, &[&item("home")?, &item("library")?, &item("tools")?])?;
    #[cfg(target_os = "macos")]
    {
        let folio = Submenu::with_items(app, "Folio", true, &[&item("about")?, &line()?, &PredefinedMenuItem::hide(app, None)?, &PredefinedMenuItem::hide_others(app, None)?, &PredefinedMenuItem::show_all(app, None)?, &line()?, &item("quit")?])?;
        // Without these entries a Mac has no Cmd+C and Cmd+V in the window.
        let edit = Submenu::with_items(app, "Edit", true, &[&PredefinedMenuItem::undo(app, None)?, &PredefinedMenuItem::redo(app, None)?, &line()?, &PredefinedMenuItem::cut(app, None)?, &PredefinedMenuItem::copy(app, None)?, &PredefinedMenuItem::paste(app, None)?, &PredefinedMenuItem::select_all(app, None)?])?;
        let window = Submenu::with_items(app, "Window", true, &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::maximize(app, None)?, &PredefinedMenuItem::fullscreen(app, None)?])?;
        Menu::with_items(app, &[&folio, &file, &edit, &view, &window])
    }
    #[cfg(not(target_os = "macos"))]
    {
        file.append_items(&[&line()?, &item("quit")?])?;
        let help = Submenu::with_items(app, "Help", true, &[&item("about")?])?;
        Menu::with_items(app, &[&file, &view, &help])
    }
}

/// Header values are plain ASCII, so the page sends the name as hexadecimal UTF-8.
fn decode_name(hex: &str) -> String {
    let bytes: Option<Vec<u8>> = hex.as_bytes().chunks(2).map(|p| std::str::from_utf8(p).ok().and_then(|s| u8::from_str_radix(s, 16).ok())).collect();
    bytes.and_then(|b| String::from_utf8(b).ok()).unwrap_or_default()
}

fn only_in_test(folio: &Folio) -> Result<(), String> {
    folio.test.as_ref().map(|_| ()).ok_or_else(|| "Only in the self-test.".into())
}

/// How fast do documents travel between the window and the app? Gives back what it gets.
#[tauri::command]
async fn echo(folio: State<'_, Folio>, request: Request<'_>) -> Result<Response, String> {
    only_in_test(&folio)?;
    let raw = matches!(request.body(), InvokeBody::Raw(_));
    let mut data = body(&request)?;
    data.push(raw as u8);
    Ok(Response::new(data))
}

#[tauri::command]
fn trial(folio: State<'_, Folio>) -> serde_json::Value {
    serde_json::json!({ "test": folio.test.is_some(), "start": folio.test.as_ref().map(|d| if !d.join("first.json").exists() { "first" } else if !d.join("second.json").exists() { "second" } else { "opened" }),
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
    if let (Some(folder), true) = (&folio.test, ["first", "second", "opened"].contains(&name.as_str())) {
        let _ = std::fs::write(folder.join(format!("{name}.json")), serde_json::to_vec_pretty(&result).unwrap_or_default());
        app.exit(0);
    }
}

/// Is the system's key store usable, and does it still know a value after a restart?
#[tauri::command]
async fn secret(folio: State<'_, Folio>, value: Option<String>) -> Result<Option<String>, String> {
    only_in_test(&folio)?;
    #[cfg(any(windows, target_os = "macos"))]
    {
        let entry = keyring::Entry::new("dev.pages.foliospace", "self-test").map_err(|e| e.to_string())?;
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

/// Files that a Mac named before Folio was ready for them.
#[cfg(target_os = "macos")]
static EARLY: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

fn main() {
    let folio = Folio { started: Instant::now(), asked: Mutex::default(), google: Default::default(), test: std::env::var_os("FOLIO_SELF_TEST").map(PathBuf::from).filter(|p| p.is_dir()) };
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(folio)
        .menu(menu)
        .on_menu_event(|app, event| match MENU.iter().find(|m| event.id() == m.0) {
            Some(("quit", ..)) => {
                if ask_to_close(app) {
                    app.exit(0);
                }
            }
            Some((id, ..)) => tell(app, id),
            None => {}
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && !ask_to_close(window.app_handle()) {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![choose, arrived, read, save, update, leave, returned, print, folder, folder_choose, folder_leave, folder_new, folder_move, folder_away, trial, step, finish, secret, echo])
        .setup(move |app| {
            let answered = app.handle().clone();
            let own = app.path().app_data_dir()?;
            std::fs::create_dir_all(&own)?;
            let given = files::named(std::env::args_os().skip(1));
            let started = app.path().resource_dir().map_err(|e| e.to_string()).and_then(|folder| {
                let files = Arc::new(site::Site::open(&folder.join("site")).map_err(|e| format!("Folio's files are not complete ({e})."))?);
                let listen = move |text: String| {
                    let wanted = answered.state::<Folio>().google.answered(&text);
                    if wanted {
                        to_front(&answered, "returned");
                    }
                    wanted
                };
                site::serve(files.clone(), Box::new(listen)).map_err(|_| "Folio is already open, or another program uses its address. Close it and start Folio again.".to_string())?;
                Ok(files)
            });
            let handle = app.handle().clone();
            let site_files = match started {
                Ok(files) => files,
                Err(text) => {
                    note(&app.state::<Folio>(), &text);
                    if app.state::<Folio>().test.is_some() {
                        std::process::exit(2);
                    }
                    if files::hand_over(&own, &given) {
                        std::process::exit(0);
                    }
                    app.dialog().message(text).title("Folio").kind(MessageDialogKind::Error).show(move |_| handle.exit(1));
                    return Ok(());
                }
            };
            let entrance = site_files.entrance();
            let known = Files::open(&own);
            known.queue(given);
            #[cfg(target_os = "macos")]
            known.queue(EARLY.lock().unwrap().drain(..));
            app.manage(known);
            let later = handle.clone();
            files::watch_inbox(&own, move |paths| {
                later.state::<Files>().queue(paths);
                to_front(&later, "arrived");
            });
            let (handle_outside, handle_links) = (handle.clone(), handle.clone());
            let home = format!("http://127.0.0.1:{}/", site::PORT);
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(entrance.parse()?))
                .title("Folio")
                .inner_size(1280.0, 860.0)
                .min_inner_size(360.0, 520.0)
                .disable_drag_drop_handler() // Folio's own drop areas take the files.
                // Other websites never open in this window. Those that Folio needs open in the person's own browser.
                .on_navigation(move |url| {
                    let own = url.as_str().starts_with(&home) || matches!(url.scheme(), "blob" | "about");
                    if !own {
                        handle_outside.state::<Folio>().google.open(url);
                    }
                    own
                })
                .on_new_window(move |url, _| {
                    handle_links.state::<Folio>().google.open(&url);
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;
            if app.state::<Folio>().test.is_some() {
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(900));
                    note(&handle.state::<Folio>(), "Stopped after 15 minutes");
                    handle.exit(3);
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Folio could not start")
        .run(|_app, _event| {
            // A Mac names the files in a message, also when it starts Folio for them.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                let paths: Vec<PathBuf> = urls.iter().filter_map(|u| u.to_file_path().ok()).collect();
                if let Some(known) = _app.try_state::<Files>() {
                    known.queue(paths);
                    to_front(_app, "arrived");
                } else {
                    EARLY.lock().unwrap().extend(paths);
                }
            }
        });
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
