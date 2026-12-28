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

/// Takes what Google answered in the person's browser. Says whether Folio had asked for it.
pub type Returned = Box<dyn Fn(String) -> bool + Send + Sync>;

pub struct Site {
    /// Made anew at each start. Only the app's own window has it, as a cookie.
    key: String,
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
        Ok(Self { key: random()?, rules: serde_json::from_slice(&std::fs::read(rules)?)?, files })
    }

    /// The first address of the app's window. It leaves the key behind, so that reloading works too.
    pub fn entrance(&self) -> String {
        format!("http://127.0.0.1:{PORT}/enter/{}", self.key)
    }

    fn enter(&self, target: &str) -> Option<Headers> {
        same(target.strip_prefix("/enter/")?, &self.key).then(|| vec![("Location".into(), "/workspace/".into()), ("Set-Cookie".into(), format!("folio-window={}; Path=/; HttpOnly; SameSite=Strict", self.key))])
    }

    fn is_window(&self, cookies: &str) -> bool {
        cookies.split(';').filter_map(|c| c.trim().strip_prefix("folio-window=")).any(|v| same(v, &self.key))
    }

    pub fn answer(&self, target: &str) -> Option<(Headers, Vec<u8>)> {
        let path = decode(target.split(['?', '#']).next()?)?;
        let found = if path.ends_with('/') { self.files.get(&format!("{path}index.html")) } else { self.files.get(&path).or_else(|| self.files.get(&format!("{path}.html"))) }?;
        let mut headers = self.rules.iter().find(|(start, _)| path.starts_with(start.as_str()))?.1.clone();
        headers.push(("Content-Type".into(), kind(found).into()));
        Some((headers, std::fs::read(found).ok()?))
    }
}

fn random() -> io::Result<String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| io::Error::other(e.to_string()))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |n, (x, y)| n | (x ^ y)) == 0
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
pub fn serve(site: Arc<Site>, returned: Returned) -> io::Result<()> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, PORT))?;
    let returned = Arc::new(returned);
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let (site, returned) = (site.clone(), returned.clone());
            std::thread::spawn(move || {
                let _ = reply(stream, &site, &returned);
            });
        }
    });
    Ok(())
}

fn reply(stream: TcpStream, site: &Site, returned: &Returned) -> io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(30)))?;
    let mut reader = BufReader::new(stream.try_clone()?.take(32 * 1024));
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let (mut host, mut origin, mut cookies, mut length) = (String::new(), String::new(), String::new(), 0usize);
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line)? == 0 || line.trim().is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':') {
            match name.to_ascii_lowercase().as_str() {
                "host" => host = value.trim().to_string(),
                "origin" => origin = value.trim().to_string(),
                "cookie" => cookies = value.trim().to_string(),
                "content-length" => length = value.trim().parse().unwrap_or(usize::MAX),
                _ => {}
            }
        }
    }
    let mut parts = first.split(' ');
    let (method, target) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""));
    // A website that points its own name at 127.0.0.1 sends that name here.
    let own = host == format!("127.0.0.1:{PORT}");
    let read = own && (method == "GET" || method == "HEAD");
    let start = matches!(target.split('?').next(), Some("/workspace/" | "/workspace/index.html" | "/workspace" | "/workspace/index"));
    let (status, headers, body) = if own && method == "POST" && target == "/returned" && origin == format!("http://{host}") && (1..=16 * 1024).contains(&length) {
        // Only the page below can send this: a website has another origin.
        let mut text = vec![0; length];
        reader.read_exact(&mut text)?;
        let wanted = String::from_utf8(text).is_ok_and(|text| returned(text));
        (if wanted { "204 No Content" } else { "403 Forbidden" }, Vec::new(), Vec::new())
    } else if let Some(headers) = if read { site.enter(target) } else { None } {
        ("302 Found", headers, Vec::new())
    } else {
        // Folio itself opens only in the app's window. A normal browser comes here when Google sends it back, and gets a small page that hands the answer on.
        let target = if start && !site.is_window(&cookies) { "/workspace/returned.html" } else { target };
        match if read { site.answer(target) } else { None } {
            Some((headers, body)) => ("200 OK", headers, body),
            None => ("404 Not Found", Vec::new(), Vec::new()),
        }
    };
    let mut head = format!("HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: {}\r\n", body.len(), if status.starts_with("200") { "no-cache" } else { "no-store" });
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
        std::fs::write(root.join("workspace/returned.html"), "handing on").unwrap();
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

    fn ask(request: String) -> String {
        let mut line = TcpStream::connect((Ipv4Addr::LOCALHOST, PORT)).unwrap();
        line.write_all(request.as_bytes()).unwrap();
        let mut text = String::new();
        line.read_to_string(&mut text).unwrap();
        text
    }

    #[test]
    fn folio_opens_only_in_its_own_window() {
        let s = Arc::new(site());
        let got = Arc::new(std::sync::Mutex::new(Vec::new()));
        let list = got.clone();
        serve(s.clone(), Box::new(move |text| { list.lock().unwrap().push(text.clone()); text == "state=wanted" })).unwrap();
        let get = |path: &str, more: &str| ask(format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\n{more}\r\n"));
        assert!(get("/workspace/?code=1&state=x", "").ends_with("handing on"));
        assert!(get("/workspace/", "Cookie: folio-window=\r\n").ends_with("handing on"));
        assert!(get("/enter/", "").starts_with("HTTP/1.1 404") && get("/enter/0000", "").starts_with("HTTP/1.1 404"));
        let door = get(s.entrance().split_once(&PORT.to_string()).unwrap().1, "");
        assert!(door.starts_with("HTTP/1.1 302") && door.contains("SameSite=Strict"));
        assert!(get("/workspace/", &format!("Cookie: a=b; folio-window={}\r\n", s.key)).ends_with("start"));
        assert!(ask(format!("GET /workspace/ HTTP/1.1\r\nHost: evil.example\r\nCookie: folio-window={}\r\n\r\n", s.key)).starts_with("HTTP/1.1 404"));
        let post = |origin: &str, text: &str| ask(format!("POST /returned HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\n{origin}Content-Length: {}\r\n\r\n{text}", text.len()));
        let own = format!("Origin: http://127.0.0.1:{PORT}\r\n");
        for origin in ["", "Origin: https://evil.example\r\n", "Origin: null\r\n"] {
            assert!(post(origin, "state=wanted").starts_with("HTTP/1.1 404"));
        }
        assert!(got.lock().unwrap().is_empty());
        assert!(post(&own, "state=wanted").starts_with("HTTP/1.1 204") && post(&own, "state=other").starts_with("HTTP/1.1 403"));
    }

    #[test]
    fn uses_the_first_fitting_rule() {
        let s = site();
        assert_eq!(s.answer("/workspace/").unwrap().0[0].1, "special");
        assert_eq!(s.answer("/tool.html").unwrap().0[0].1, "all");
    }
}
