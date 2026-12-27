//! Hands out Folio's own program files, and nothing else, to its own window.
//! macOS gives a page the shared memory that LibreOffice needs only at an address like http://127.0.0.1, not at Tauri's own address.
use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

pub const PORT: u16 = 47815;
pub type Headers = Vec<(String, String)>;

pub struct Site {
    files: HashMap<String, PathBuf>,
    rules: Vec<(String, Headers)>,
}

impl Site {
    /// Lists all files at the start. A request can only name one of them, so no path can lead out of the folder.
    pub fn open(root: &Path) -> io::Result<Self> {
        let mut files = HashMap::new();
        let mut folders = vec![root.to_path_buf()];
        while let Some(folder) = folders.pop() {
            for entry in std::fs::read_dir(folder)? {
                let entry = entry?;
                if entry.file_type()?.is_dir() {
                    folders.push(entry.path());
                } else {
                    let path = entry.path();
                    let name = path.strip_prefix(root).map_err(io::Error::other)?.iter().map(|p| p.to_string_lossy()).collect::<Vec<_>>().join("/");
                    files.insert(format!("/{name}"), path);
                }
            }
        }
        let rules = files.remove("/headers.json").ok_or_else(|| io::Error::other("headers.json is missing"))?;
        Ok(Self { rules: serde_json::from_slice(&std::fs::read(rules)?)?, files })
    }

    pub fn answer(&self, target: &str) -> Option<(Headers, Vec<u8>)> {
        let path = decode(target.split(['?', '#']).next()?)?;
        let found = if path.ends_with('/') { self.files.get(&format!("{path}index.html")) } else { self.files.get(&path).or_else(|| self.files.get(&format!("{path}.html"))) }?;
        let mut headers = self.rules.iter().find(|(start, _)| path.starts_with(start.as_str()))?.1.clone();
        headers.push(("Content-Type".into(), kind(found).into()));
        Some((headers, std::fs::read(found).ok()?))
    }
}

fn decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let (mut out, mut i) = (Vec::with_capacity(bytes.len()), 0);
    while i < bytes.len() {
        if bytes[i] == b'%' {
            out.push(u8::from_str_radix(std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn kind(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json",
        "webmanifest" => "application/manifest+json",
        "wasm" => "application/wasm",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "txt" | "md" => "text/plain; charset=utf-8",
        "pdf" => "application/pdf",
        "gz" => "application/gzip",
        _ => "application/octet-stream",
    }
}

/// Fails if another program already uses the address. Folio must not start then: its window would trust that program.
pub fn serve(site: Arc<Site>) -> io::Result<()> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, PORT))?;
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let site = site.clone();
            std::thread::spawn(move || {
                let _ = reply(stream, &site);
            });
        }
    });
    Ok(())
}

fn reply(stream: TcpStream, site: &Site) -> io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut reader = BufReader::new(stream.try_clone()?.take(32 * 1024));
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let mut host = String::new();
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line)? == 0 || line.trim().is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':') {
            if name.eq_ignore_ascii_case("host") {
                host = value.trim().to_string();
            }
        }
    }
    let mut parts = first.split(' ');
    let (method, target) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""));
    // A website that points its own name at 127.0.0.1 sends that name here.
    let answer = if host == format!("127.0.0.1:{PORT}") && (method == "GET" || method == "HEAD") { site.answer(target) } else { None };
    let (status, headers, body) = match answer {
        Some((headers, body)) => ("200 OK", headers, body),
        None => ("404 Not Found", Vec::new(), Vec::new()),
    };
    let mut head = format!("HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-cache\r\n", body.len());
    for (name, value) in headers {
        head.push_str(&format!("{name}: {value}\r\n"));
    }
    let mut stream = stream;
    stream.write_all(head.as_bytes())?;
    stream.write_all(b"\r\n")?;
    if method != "HEAD" {
        stream.write_all(&body)?;
    }
    stream.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn site() -> Site {
        let root = std::env::temp_dir().join(format!("folio-site-{}-{:?}", std::process::id(), std::thread::current().id()));
        std::fs::create_dir_all(root.join("workspace")).unwrap();
        std::fs::write(root.join("workspace/index.html"), "start").unwrap();
        std::fs::write(root.join("tool.html"), "tool").unwrap();
        std::fs::write(root.join("headers.json"), r#"[["/workspace/",[["X","special"]]],["/",[["X","all"]]]]"#).unwrap();
        std::fs::write(root.parent().unwrap().join("folio-secret.txt"), "secret").unwrap();
        Site::open(&root).unwrap()
    }

    #[test]
    fn finds_only_its_own_files() {
        let s = site();
        assert_eq!(s.answer("/workspace/?a=1").unwrap().1, b"start");
        assert_eq!(s.answer("/tool").unwrap().1, b"tool");
        for bad in ["/../folio-secret.txt", "/%2e%2e/folio-secret.txt", "/workspace/..%2f..%2ffolio-secret.txt", "/etc/passwd", "//etc/passwd", "/headers.json", "", "/%", "/%zz", "/%ff"] {
            assert!(s.answer(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn uses_the_first_fitting_rule() {
        let s = site();
        assert_eq!(s.answer("/workspace/").unwrap().0[0].1, "special");
        assert_eq!(s.answer("/tool.html").unwrap().0[0].1, "all");
    }
}
