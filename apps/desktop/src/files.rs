//! Files on the person's computer: only those they picked, or opened from Finder or Explorer. The page never sees a path, only a number and a name.
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant, UNIX_EPOCH};

pub const LARGEST: u64 = 150 * 1024 * 1024;
pub const TOO_LARGE: &str = "Files can be up to 150 MB.";

/// How a file looked when Folio last read or wrote it. If it looks different later, another program changed it.
#[derive(Clone, Copy, PartialEq, Serialize, Deserialize)]
pub(crate) struct Stamp {
    pub size: u64,
    modified: u64,
}

#[derive(Clone, Serialize, Deserialize)]
pub(crate) struct Known {
    pub path: PathBuf,
    pub seen: Option<Stamp>,
}

#[derive(Default, Serialize, Deserialize)]
pub(crate) struct List {
    pub last: u32,
    pub files: HashMap<u32, Known>,
}

#[derive(Serialize)]
pub struct Opened {
    pub id: u32,
    pub name: String,
    pub size: u64,
    /// Changed by another program since Folio read it, or never read.
    pub changed: bool,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Written {
    Saved,
    Changed,
    Gone,
}

pub struct Files {
    /// The list outlives a restart, so a document still knows where it came from.
    pub(crate) store: PathBuf,
    pub(crate) list: Mutex<List>,
    waiting: Mutex<VecDeque<PathBuf>>,
}

pub(crate) fn stamp(path: &Path) -> io::Result<Stamp> {
    let info = std::fs::metadata(path)?;
    if !info.is_file() {
        return Err(io::Error::other("This is not a file."));
    }
    let modified = info.modified()?.duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0);
    Ok(Stamp { size: info.len(), modified })
}

/// First a new file beside the old one, then the change of names: a full disk never leaves half a document.
pub fn write_whole(target: &Path, data: &[u8]) -> io::Result<()> {
    let mut part = target.as_os_str().to_owned();
    part.push(format!(".{}.part", std::process::id()));
    let done = (|| {
        let mut file = std::fs::OpenOptions::new().write(true).create_new(true).open(&part)?;
        file.write_all(data)?;
        file.sync_all()?;
        if let Ok(old) = std::fs::metadata(target) {
            std::fs::set_permissions(&part, old.permissions())?;
        }
        std::fs::rename(&part, target)
    })();
    // A leftover with this name can only be Folio's own; if it was there before, the next try finds it gone.
    if done.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    done
}

impl Files {
    pub fn open(folder: &Path) -> Self {
        let store = folder.join("opened-files.json");
        let list = std::fs::read(&store).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        Self { store, list: Mutex::new(list), waiting: Mutex::default() }
    }

    pub(crate) fn keep(&self, list: &List) {
        if let Ok(text) = serde_json::to_vec(list) {
            let _ = write_whole(&self.store, &text);
        }
    }

    pub fn queue(&self, paths: impl IntoIterator<Item = PathBuf>) {
        self.waiting.lock().unwrap().extend(paths);
    }

    /// Files that were opened from outside since the last time. What can't be opened is named, so nothing disappears silently.
    pub fn waiting(&self) -> (Vec<Opened>, Vec<String>) {
        let paths: Vec<_> = self.waiting.lock().unwrap().drain(..).collect();
        let (mut good, mut bad) = (Vec::new(), Vec::new());
        for path in paths {
            match self.add(&path) {
                Ok(file) => good.push(file),
                Err(text) => bad.push(format!("{}: {text}", name_of(&path))),
            }
        }
        (good, bad)
    }

    /// The same file always has the same number, also through a shortcut or another spelling of its path.
    pub fn add(&self, path: &Path) -> Result<Opened, String> {
        let path = std::fs::canonicalize(path).map_err(|_| "This file can't be found.")?;
        let now = stamp(&path).map_err(|e| e.to_string())?;
        if now.size > LARGEST {
            return Err(TOO_LARGE.into());
        }
        let mut list = self.list.lock().unwrap();
        let found = list.files.iter().find(|(_, k)| k.path == path).map(|(id, k)| (*id, k.seen));
        let (id, seen) = found.unwrap_or_else(|| {
            list.last += 1;
            let id = list.last;
            list.files.insert(id, Known { path: path.clone(), seen: None });
            (id, None)
        });
        self.keep(&list);
        Ok(Opened { id, name: name_of(&path), size: now.size, changed: seen != Some(now) })
    }

    pub fn read(&self, id: u32) -> Result<Vec<u8>, String> {
        let path = self.path(id)?;
        let before = stamp(&path).map_err(|e| e.to_string())?;
        if before.size > LARGEST {
            return Err(TOO_LARGE.into());
        }
        let data = std::fs::read(&path).map_err(|e| e.to_string())?;
        self.saw(id, before);
        Ok(data)
    }

    /// Writes a new version to where the file came from. If another program changed it meanwhile, only with "over".
    pub fn write(&self, id: u32, data: &[u8], over: bool) -> Result<Written, String> {
        let known = self.list.lock().unwrap().files.get(&id).cloned().ok_or("Choose the file again.")?;
        match stamp(&known.path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Written::Gone),
            Err(e) => return Err(e.to_string()),
            Ok(now) if !over && known.seen != Some(now) => return Ok(Written::Changed),
            Ok(_) => {}
        }
        write_whole(&known.path, data).map_err(|e| e.to_string())?;
        self.saw(id, stamp(&known.path).map_err(|e| e.to_string())?);
        Ok(Written::Saved)
    }

    /// A place the person chose in the system's save window.
    pub fn write_new(&self, path: &Path, data: &[u8]) -> Result<u32, String> {
        write_whole(path, data).map_err(|e| e.to_string())?;
        let id = self.add(path)?.id;
        let path = self.path(id)?;
        self.saw(id, stamp(&path).map_err(|e| e.to_string())?);
        Ok(id)
    }

    pub(crate) fn path(&self, id: u32) -> Result<PathBuf, String> {
        self.list.lock().unwrap().files.get(&id).map(|k| k.path.clone()).ok_or_else(|| "Choose the file again.".into())
    }

    fn saw(&self, id: u32, now: Stamp) {
        let mut list = self.list.lock().unwrap();
        if let Some(known) = list.files.get_mut(&id) {
            known.seen = Some(now);
        }
        self.keep(&list);
    }
}

pub fn name_of(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

/// What a start names on the command line, seen from the folder where it was typed. Anything that is not a file is ignored.
pub fn named(words: impl Iterator<Item = std::ffi::OsString>) -> Vec<PathBuf> {
    words.filter_map(|w| std::fs::canonicalize(w).ok()).filter(|p| p.is_file()).collect()
}

/// Folio is open once. A second start leaves its files in a folder that only this person can write to, and the open Folio takes them from there.
/// Not over the address of the window: any website could ask there.
pub fn hand_over(folder: &Path, paths: &[PathBuf]) -> bool {
    let inbox = folder.join("inbox");
    let note = inbox.join(format!("{}.json", std::process::id()));
    let left = std::fs::create_dir_all(&inbox).is_ok() && serde_json::to_vec(paths).is_ok_and(|text| write_whole(&note, &text).is_ok());
    let began = Instant::now();
    while left && began.elapsed() < Duration::from_secs(5) {
        if !note.exists() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let _ = std::fs::remove_file(&note);
    false
}

/// Calls "found" for every later start. Notes from before this start are thrown away.
pub fn watch_inbox(folder: &Path, found: impl Fn(Vec<PathBuf>) + Send + 'static) {
    let inbox = folder.join("inbox");
    let _ = std::fs::remove_dir_all(&inbox);
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(400));
        for entry in std::fs::read_dir(&inbox).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.extension().is_some_and(|e| e == "json") {
                if let Some(paths) = std::fs::read(&path).ok().and_then(|b| serde_json::from_slice::<Vec<PathBuf>>(&b).ok()) {
                    if std::fs::remove_file(&path).is_ok() {
                        found(paths);
                    }
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let path = std::env::temp_dir().join(format!("folio-files-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&path);
        std::fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn saves_back_to_where_it_came_from() {
        let dir = folder("back");
        let doc = dir.join("Übung বাংলা.docx");
        std::fs::write(&doc, "one").unwrap();
        let files = Files::open(&dir);
        let opened = files.add(&doc).unwrap();
        assert!(opened.changed && opened.name == "Übung বাংলা.docx");
        assert_eq!(files.write(opened.id, b"x", false).unwrap(), Written::Changed, "never read, so never replaced");
        assert_eq!(files.read(opened.id).unwrap(), b"one");
        assert!(!files.add(&doc).unwrap().changed);
        assert_eq!(files.write(opened.id, b"second", false).unwrap(), Written::Saved);
        assert_eq!(std::fs::read(&doc).unwrap(), b"second");
        // After a restart the number still stands for the same file.
        let again = Files::open(&dir);
        assert_eq!(again.add(&dir.join(".").join("Übung বাংলা.docx")).unwrap().id, opened.id);
        assert_eq!(again.write(opened.id, b"third", false).unwrap(), Written::Saved);
        assert!(std::fs::read_dir(&dir).unwrap().flatten().all(|f| !name_of(&f.path()).ends_with(".part")));
    }

    #[test]
    fn never_replaces_what_another_program_wrote() {
        let dir = folder("other");
        let doc = dir.join("a.pdf");
        std::fs::write(&doc, "one").unwrap();
        let files = Files::open(&dir);
        let id = files.add(&doc).unwrap().id;
        files.read(id).unwrap();
        std::fs::write(&doc, "from elsewhere").unwrap();
        assert_eq!(files.write(id, b"mine", false).unwrap(), Written::Changed);
        assert_eq!(std::fs::read(&doc).unwrap(), b"from elsewhere");
        assert!(files.add(&doc).unwrap().changed);
        assert_eq!(files.write(id, b"mine", true).unwrap(), Written::Saved);
        std::fs::remove_file(&doc).unwrap();
        assert_eq!(files.write(id, b"mine", true).unwrap(), Written::Gone);
        assert!(!doc.exists());
    }

    #[test]
    fn opens_only_what_was_given() {
        let dir = folder("only");
        std::fs::write(dir.join("secret.txt"), "secret").unwrap();
        let files = Files::open(&dir);
        assert!(files.read(1).is_err() && files.write(1, b"x", true).is_err());
        assert!(files.add(&dir).is_err(), "a folder is not a file");
        files.queue([dir.join("missing.pdf"), dir.join("secret.txt")]);
        let (good, bad) = files.waiting();
        assert!(good.len() == 1 && bad.len() == 1 && bad[0].starts_with("missing.pdf"));
        assert!(files.waiting().0.is_empty());
        assert_eq!(named(["--flag".into(), dir.clone().into(), dir.join("secret.txt").into()].into_iter()).len(), 1);
    }

    #[test]
    fn a_second_start_hands_its_files_over() {
        let dir = folder("inbox");
        assert!(!hand_over(&dir, &[]), "nobody is there to take them");
        let (send, take) = std::sync::mpsc::channel();
        watch_inbox(&dir, move |paths| send.send(paths).unwrap());
        assert!(hand_over(&dir, &[PathBuf::from("/x/a.pdf")]));
        assert_eq!(take.recv_timeout(Duration::from_secs(5)).unwrap(), [PathBuf::from("/x/a.pdf")]);
    }
}
