//! Opens the few websites that Folio leads to in the person's own browser, and remembers what was asked there. Google refuses to sign people in inside an app's window.
use std::process::Command;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Url;

const PLACES: [&str; 8] = ["accounts.google.com", "drive.google.com", "docs.google.com", "foliospace.pages.dev", "github.com", "localsend.org", "www.berlin.de", "indianvisaonline.gov.in"];

#[derive(Default)]
pub struct Google {
    /// The one question that is open: its "state", a random value the page or the server made, and when it was asked.
    asked: Mutex<Option<(String, Instant)>>,
    answer: Mutex<Option<String>>,
}

pub fn allowed(url: &Url) -> bool {
    // Folio's own licenses and help pages, which the app hands out anyway.
    if url.scheme() == "http" && url.host_str() == Some("127.0.0.1") && url.port() == Some(crate::site::PORT) {
        return !url.path().starts_with("/enter");
    }
    url.scheme() == "https" && url.host_str().is_some_and(|h| PLACES.contains(&h)) && url.port().is_none() && url.username().is_empty() && url.password().is_none()
}

fn state(url: &Url) -> Option<String> {
    url.query_pairs().find(|(name, _)| name == "state").map(|(_, value)| value.into_owned()).filter(|s| s.len() >= 20)
}

impl Google {
    pub fn open(&self, url: &Url) {
        if !allowed(url) {
            return;
        }
        if url.host_str() == Some("accounts.google.com") {
            *self.asked.lock().unwrap() = state(url).map(|s| (s, Instant::now()));
        }
        browse(url.as_str());
    }

    /// Only the answer to the open question counts, once and within ten minutes. Anything else could be a stranger's account slipped in.
    pub fn answered(&self, text: &str) -> bool {
        let Ok(found) = Url::parse(&format!("http://x/?{text}")) else { return false };
        let mut asked = self.asked.lock().unwrap();
        let fits = asked.as_ref().is_some_and(|(s, since)| since.elapsed() < Duration::from_secs(600) && state(&found).as_ref() == Some(s));
        if fits {
            *asked = None;
            *self.answer.lock().unwrap() = Some(text.to_string());
        }
        fits
    }

    pub fn take(&self) -> Option<String> {
        self.answer.lock().unwrap().take()
    }
}

/// A fixed program of the system gets one checked address as one argument, without a shell.
fn browse(address: &str) {
    #[cfg(target_os = "macos")]
    let mut open = Command::new("/usr/bin/open");
    #[cfg(windows)]
    let mut open = {
        let folder = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        let mut c = Command::new(std::path::Path::new(&folder).join("System32").join("rundll32.exe"));
        c.arg("url.dll,FileProtocolHandler");
        c
    };
    #[cfg(not(any(windows, target_os = "macos")))]
    let mut open = Command::new("xdg-open");
    if let Ok(mut child) = open.arg(address).spawn() {
        std::thread::spawn(move || child.wait());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_known_places() {
        for (address, good) in [("https://accounts.google.com/o/oauth2/v2/auth?state=1", true), ("http://accounts.google.com/", false), ("https://accounts.google.com.evil.example/", false), ("https://x@accounts.google.com/", false),
            ("https://accounts.google.com:8443/", false), ("file:///etc/passwd", false), ("javascript:alert(1)", false), ("https://example.com/", false),
            ("http://127.0.0.1:47815/OPEN-SOURCE-LICENSES.txt", true), ("http://127.0.0.1:47815/enter/x", false), ("http://127.0.0.1:80/", false)] {
            assert_eq!(allowed(&Url::parse(address).unwrap()), good, "{address}");
        }
    }

    #[test]
    fn takes_only_the_answer_it_waits_for() {
        let google = Google::default();
        assert!(!google.answered("id_token=a&state=signin.0123456789012345"));
        *google.asked.lock().unwrap() = Some(("signin.0123456789012345".into(), Instant::now()));
        assert!(!google.answered("id_token=a&state=signin.other6789012345") && !google.answered("id_token=a") && !google.answered(""));
        assert!(google.answered("id_token=a&state=signin.0123456789012345"));
        assert!(!google.answered("id_token=b&state=signin.0123456789012345"), "only once");
        assert_eq!(google.take().as_deref(), Some("id_token=a&state=signin.0123456789012345"));
        assert_eq!(google.take(), None);
    }
}
