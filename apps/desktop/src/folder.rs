//! One folder of the person's choice, where Folio's documents also lie as ordinary files. Nothing outside it is reached from here, and nothing in it is ever
//! deleted: what is deleted in Folio goes into the subfolder "Folio Trash". Which side wins is decided in folder.js; here is only what may be done.
use crate::files::{name_of, stamp, write_whole, Files, Known, LARGEST};
use serde::Serialize;
use std::io;
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, SystemTime};

pub const TRASH: &str = "Folio Trash";
const MOST: usize = 2000;
const DEEPEST: usize = 12;

#[derive(Debug, Serialize)]
pub struct Entry {
    pub id: u32,
    /// Seen from the chosen folder, with "/" on every system.
    pub path: String,
    pub size: u64,
    pub changed: bool,
    /// Written a moment ago, perhaps still being copied.
    pub fresh: bool,
}

#[derive(Debug, Serialize)]
pub struct Inside {
    pub name: String,
    pub files: Vec<Entry>,
    /// Numbers of files that were opened from other places. They stay where they are.
    pub outside: Vec<u32>,
    pub too_large: Vec<String>,
}

/// Names that systems and programs use for themselves.
fn theirs(name: &str) -> bool {
    name.starts_with(['.', '~']) || name.ends_with(".part") || name.ends_with(".tmp") || ["desktop.ini", "thumbs.db", "icon\r"].contains(&name.to_lowercase().as_str())
}

fn walk(folder: &Path, depth: usize, found: &mut Vec<PathBuf>) -> io::Result<()> {
    for entry in std::fs::read_dir(folder)? {
        let entry = entry?;
        let (path, kind) = (entry.path(), entry.file_type()?);
        let name = name_of(&path);
        // Links are not followed: they could lead out of the folder.
        if theirs(&name) || kind.is_symlink() || (depth == 0 && name == TRASH) {
            continue;
        }
        if kind.is_dir() {
            if depth < DEEPEST {
                walk(&path, depth + 1, found)?;
            }
        } else if kind.is_file() {
            found.push(path);
            if found.len() > MOST {
                return Err(io::Error::other(format!("This folder has more than {MOST} files. Choose a smaller or an empty one.")));
            }
        }
    }
    Ok(())
}

/// One part of a path, as every system accepts it.
fn part(text: &str) -> String {
    let clean: String = text.chars().map(|c| if c.is_control() || "<>:\"|?*\\/".contains(c) { '-' } else { c }).collect();
    let clean = clean.trim_end_matches(['.', ' ']).trim_start();
    let stem = clean.split('.').next().unwrap_or("").to_uppercase();
    let device = ["CON", "PRN", "AUX", "NUL"].contains(&stem.as_str()) || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.ends_with(|c: char| c.is_ascii_digit()));
    if clean.is_empty() || device || theirs(clean) { format!("_{clean}") } else { clean.to_string() }
}

/// Makes the subfolders and finds a free name. Never leaves the chosen folder, also not through a link inside it.
fn place(root: &Path, wanted: &str, own: Option<&Path>) -> Result<PathBuf, String> {
    let parts: Vec<_> = wanted.split('/').filter(|p| !p.is_empty()).map(part).collect();
    let (name, folders) = parts.split_last().ok_or("This file has no name.")?;
    if folders.len() > DEEPEST {
        return Err("Too many folders inside each other.".into());
    }
    let mut at = root.to_path_buf();
    for folder in folders {
        at.push(folder);
        match std::fs::symlink_metadata(&at) {
            Ok(info) if info.is_dir() => {}
            Ok(_) => return Err(format!("“{folder}” is not a folder.")),
            Err(_) => std::fs::create_dir(&at).map_err(|e| e.to_string())?,
        }
    }
    let (stem, end) = name.rsplit_once('.').filter(|(s, _)| !s.is_empty()).map(|(s, e)| (s, format!(".{e}"))).unwrap_or((name, String::new()));
    for n in 1..1000 {
        let path = at.join(if n == 1 { name.clone() } else { format!("{stem} ({n}){end}") });
        // On a Mac and on Windows "A.pdf" and "a.pdf" are the same file: changing only that must be possible.
        if std::fs::symlink_metadata(&path).is_err() || own.is_some_and(|o| std::fs::canonicalize(&path).is_ok_and(|p| p == o)) {
            return Ok(path);
        }
    }
    Err("Too many files with this name.".into())
}

fn root_file(store: &Path) -> PathBuf {
    store.with_file_name("folder.json")
}

impl Files {
    /// The chosen folder. An error means that there is one, but it can't be reached now: then nobody may conclude that its files are deleted.
    fn root(&self) -> Result<Option<PathBuf>, String> {
        let Some(root) = std::fs::read(root_file(&self.store)).ok().and_then(|b| serde_json::from_slice::<PathBuf>(&b).ok()) else { return Ok(None) };
        match std::fs::canonicalize(&root) {
            Ok(now) if now == root && now.is_dir() => Ok(Some(root)),
            _ => Err("Your Folio folder can't be reached.".into()),
        }
    }

    pub fn use_folder(&self, chosen: Option<&Path>, forbidden: &[PathBuf]) -> Result<(), String> {
        let file = root_file(&self.store);
        let Some(chosen) = chosen else {
            return match std::fs::remove_file(file) {
                Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e.to_string()),
                _ => Ok(()),
            };
        };
        let root = std::fs::canonicalize(chosen).map_err(|e| e.to_string())?;
        // Not a whole disk, not the person's whole home, and nothing around or inside the place where Folio keeps its own data.
        let holds = |f: &PathBuf| std::fs::canonicalize(f).is_ok_and(|f| f.starts_with(&root));
        let in_own = self.store.parent().and_then(|p| std::fs::canonicalize(p).ok()).is_some_and(|own| root.starts_with(own));
        if !root.components().any(|c| matches!(c, Component::Normal(_))) || in_own || forbidden.iter().any(holds) {
            return Err("Choose a folder of its own, for example a new one named Folio in your documents.".into());
        }
        walk(&root, 0, &mut Vec::new()).map_err(|e| e.to_string())?;
        write_whole(&file, &serde_json::to_vec(&root).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
    }

    pub fn inside(&self) -> Result<Option<Inside>, String> {
        let Some(root) = self.root()? else { return Ok(None) };
        let mut paths = Vec::new();
        walk(&root, 0, &mut paths).map_err(|e| e.to_string())?;
        paths.sort();
        let (mut files, mut too_large) = (Vec::new(), Vec::new());
        let mut list = self.list.lock().unwrap();
        let known: std::collections::HashMap<PathBuf, u32> = list.files.iter().map(|(id, k)| (k.path.clone(), *id)).collect();
        let before = list.last;
        for path in paths {
            // A file can disappear between looking and asking. The next look will tell.
            let Ok(now) = stamp(&path) else { return Err("The folder is changing just now.".into()) };
            let rel = path.strip_prefix(&root).map_err(|e| e.to_string())?.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/");
            if now.size > LARGEST {
                too_large.push(rel.clone());
                // It keeps its number, so that a file that has grown doesn't look deleted.
                if !known.contains_key(&path) {
                    continue;
                }
            }
            let id = known.get(&path).copied().unwrap_or_else(|| {
                list.last += 1;
                let id = list.last;
                list.files.insert(id, Known { path: path.clone(), seen: None });
                id
            });
            let fresh = std::fs::metadata(&path).and_then(|m| m.modified()).ok().and_then(|m| SystemTime::now().duration_since(m).ok()).is_some_and(|age| age < Duration::from_secs(2));
            files.push(Entry { id, path: rel, size: now.size, changed: list.files[&id].seen != Some(now), fresh });
        }
        if list.last != before {
            self.keep(&list);
        }
        let outside = list.files.iter().filter(|(_, k)| !k.path.starts_with(&root)).map(|(id, _)| *id).collect();
        Ok(Some(Inside { name: name_of(&root), files, outside, too_large }))
    }

    pub fn put_inside(&self, wanted: &str, data: &[u8]) -> Result<u32, String> {
        let root = self.root()?.ok_or("No folder is chosen.")?;
        self.write_new(&place(&root, wanted, None)?, data)
    }

    /// Another name or subfolder for a file in the folder.
    pub fn move_inside(&self, id: u32, wanted: &str) -> Result<(), String> {
        let root = self.root()?.ok_or("No folder is chosen.")?;
        let from = self.path(id)?;
        if !std::fs::canonicalize(&from).map_err(|e| e.to_string())?.starts_with(&root) {
            return Err("This file is not in your Folio folder.".into());
        }
        let to = place(&root, wanted, Some(&from))?;
        std::fs::rename(&from, &to).map_err(|e| e.to_string())?;
        let mut list = self.list.lock().unwrap();
        if let Some(known) = list.files.get_mut(&id) {
            known.path = to;
        }
        self.keep(&list);
        Ok(())
    }

    /// Deleted in Folio: the file stays on the computer, in "Folio Trash", and has no number any more.
    pub fn away_inside(&self, id: u32) -> Result<(), String> {
        let name = name_of(&self.path(id)?);
        self.move_inside(id, &format!("{TRASH}/{name}"))?;
        let mut list = self.list.lock().unwrap();
        list.files.remove(&id);
        self.keep(&list);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn both(name: &str) -> (PathBuf, PathBuf, Files) {
        let base = std::env::temp_dir().join(format!("folio-folder-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let (own, root) = (base.join("own"), base.join("Folio"));
        std::fs::create_dir_all(&own).unwrap();
        std::fs::create_dir_all(&root).unwrap();
        let files = Files::open(&own);
        (std::fs::canonicalize(own).unwrap(), std::fs::canonicalize(root).unwrap(), files)
    }

    #[test]
    fn stays_in_its_folder() {
        let (own, root, files) = both("stays");
        assert!(files.inside().unwrap().is_none() && files.put_inside("a.pdf", b"x").is_err());
        assert!(files.use_folder(Some(Path::new("/")), &[]).is_err());
        assert!(files.use_folder(Some(root.parent().unwrap()), std::slice::from_ref(&own)).is_err(), "a folder that holds Folio's own data");
        assert!(files.use_folder(Some(&own), &[]).is_err());
        files.use_folder(Some(&root), std::slice::from_ref(&own)).unwrap();
        for bad in ["../out.pdf", "/etc/x.pdf", "a/../../out.pdf", "..\\out.pdf", "C:\\x.pdf", "CON.txt", ".hidden", "  "] {
            let _ = files.put_inside(bad, b"x");
        }
        assert!(files.put_inside("", b"x").is_err());
        let mut base: Vec<_> = std::fs::read_dir(root.parent().unwrap()).unwrap().flatten().map(|e| name_of(&e.path())).collect();
        base.sort();
        assert_eq!(base, ["Folio", "own"]);
        let other = files.write_new(&own.join("elsewhere.pdf"), b"x").unwrap();
        assert!(files.move_inside(other, "in.pdf").is_err() && files.away_inside(other).is_err());
        assert_eq!(files.inside().unwrap().unwrap().outside, [other]);
    }

    #[cfg(unix)]
    #[test]
    fn follows_no_links() {
        let (own, root, files) = both("links");
        std::fs::write(own.join("secret.txt"), "secret").unwrap();
        std::os::unix::fs::symlink(&own, root.join("way out")).unwrap();
        std::os::unix::fs::symlink(own.join("secret.txt"), root.join("secret.txt")).unwrap();
        files.use_folder(Some(&root), &[]).unwrap();
        assert!(files.inside().unwrap().unwrap().files.is_empty());
        assert!(files.put_inside("way out/new.txt", b"x").is_err());
        files.put_inside("secret.txt", b"mine").unwrap();
        assert_eq!(std::fs::read(own.join("secret.txt")).unwrap(), b"secret");
        assert_eq!(std::fs::read(root.join("secret (2).txt")).unwrap(), b"mine");
    }

    #[test]
    fn lists_moves_and_never_deletes() {
        let (_, root, files) = both("moves");
        files.use_folder(Some(&root), &[]).unwrap();
        let id = files.put_inside("Übung/বাংলা.pdf", b"one").unwrap();
        std::fs::write(root.join("mine.txt"), "typed").unwrap();
        std::fs::write(root.join(".DS_Store"), "x").unwrap();
        let seen = files.inside().unwrap().unwrap();
        assert_eq!(seen.files.iter().map(|f| (f.path.as_str(), f.changed)).collect::<Vec<_>>(), [("mine.txt", true), ("Übung/বাংলা.pdf", false)]);
        assert!(seen.files[0].fresh && seen.outside.is_empty());
        files.move_inside(id, "mine.txt").unwrap();
        assert_eq!(std::fs::read(root.join("mine (2).txt")).unwrap(), b"one");
        assert_eq!(std::fs::read(root.join("mine.txt")).unwrap(), b"typed");
        files.away_inside(id).unwrap();
        assert_eq!(std::fs::read(root.join(TRASH).join("mine (2).txt")).unwrap(), b"one");
        assert_eq!(files.inside().unwrap().unwrap().files.len(), 1);
        std::fs::rename(&root, root.with_file_name("unplugged")).unwrap();
        assert!(files.inside().is_err(), "a missing folder is not an empty one");
        files.use_folder(None, &[]).unwrap();
        assert!(files.inside().unwrap().is_none());
    }
}
