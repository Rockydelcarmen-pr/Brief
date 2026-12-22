//! All of Brief's disk access (decision 0003). The interface asks; this file checks and does.
//!
//! Why in Rust: a crash-safe save writes a temporary file and renames it over the real one, and the
//! "did Claude change this file meanwhile?" check must happen right before that rename. Same approach as
//! Folio's project_file.rs.
//!
//! Two rules keep Brief from touching anything it shouldn't:
//!   1. the path must be inside a folder you picked (Tauri's file scope, remembered by persisted-scope);
//!   2. the path must be inside a `brief` folder and be a .json or .md file, so the app can never
//!      write a site's code, only its brief. No `..` allowed.

use serde::Serialize;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum FileError {
    /// Outside the folders you picked, or not a brief file.
    NotAllowed(String),
    /// The file doesn't exist.
    NotFound(String),
    /// The file changed on disk since Brief last read or wrote it.
    Conflict(String),
    /// Anything else the operating system reported.
    Io(String),
}

#[derive(Debug, Serialize, PartialEq)]
pub struct ReadResult {
    pub contents: String,
    /// Last-modified time in milliseconds.
    pub mtime: u64,
}

/// What the file on disk must look like for a write to go ahead.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Expect {
    /// Must not exist yet (a new page), so a page someone else just created isn't overwritten.
    Missing,
    /// Must still have this modified time (nobody changed it since we read it).
    Mtime(u64),
    /// Write regardless ("keep mine").
    Any,
}

fn io(e: std::io::Error) -> FileError {
    if e.kind() == std::io::ErrorKind::NotFound {
        FileError::NotFound(e.to_string())
    } else {
        FileError::Io(e.to_string())
    }
}

/// Rule 2: inside a `brief` folder, a .json or .md file, no `..`.
pub fn is_brief_file(path: &Path) -> bool {
    if path.components().any(|c| matches!(c, Component::ParentDir)) {
        return false;
    }
    let ext_ok = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("json") || e.eq_ignore_ascii_case("md"))
        .unwrap_or(false);
    let in_brief = path.parent().map(|p| p.components().any(|c| c.as_os_str() == "brief")).unwrap_or(false);
    ext_ok && in_brief
}

/// A folder Brief may list or create: `brief` itself or a folder inside it.
pub fn is_brief_dir(path: &Path) -> bool {
    !path.components().any(|c| matches!(c, Component::ParentDir))
        && path.components().any(|c| c.as_os_str() == "brief")
}

pub fn mtime_ms(path: &Path) -> Result<u64, FileError> {
    let modified = fs::metadata(path).and_then(|m| m.modified()).map_err(io)?;
    Ok(modified.duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0))
}

pub fn read(path: &Path) -> Result<ReadResult, FileError> {
    let contents = fs::read_to_string(path).map_err(io)?;
    Ok(ReadResult { contents, mtime: mtime_ms(path)? })
}

/// Crash-safe write: a temporary file in the same folder, flushed, then renamed over the real one
/// (all-or-nothing; replaces on Windows). Creates missing folders inside the brief. Returns the new mtime.
pub fn write_atomic(path: &Path, contents: &str, expect: Expect) -> Result<u64, FileError> {
    match expect {
        Expect::Missing if path.exists() => return Err(FileError::Conflict(path.display().to_string())),
        Expect::Mtime(m) if !path.exists() || mtime_ms(path)? != m => {
            return Err(FileError::Conflict(path.display().to_string()))
        }
        _ => {}
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(io)?;
    }
    let tmp = tmp_path(path);
    let result = (|| {
        let mut f = File::create(&tmp).map_err(io)?;
        f.write_all(contents.as_bytes()).map_err(io)?;
        f.sync_all().map_err(io)?;
        drop(f);
        fs::rename(&tmp, path).map_err(io)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result?;
    mtime_ms(path)
}

/// Names of the .json files in a folder, sorted. A missing folder is just empty.
pub fn list_json(dir: &Path) -> Result<Vec<String>, FileError> {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(io(e)),
    };
    let mut names: Vec<String> = entries
        .filter_map(|e| e.ok())
        .filter(|e| e.path().is_file())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| n.to_ascii_lowercase().ends_with(".json"))
        .collect();
    names.sort();
    Ok(names)
}

pub fn remove(path: &Path) -> Result<(), FileError> {
    fs::remove_file(path).map_err(io)
}

fn tmp_path(path: &Path) -> PathBuf {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    path.with_file_name(format!(".{name}.brief-tmp"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_brief(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("brief-test-{name}-{}", std::process::id())).join("brief");
        let _ = fs::remove_dir_all(dir.parent().unwrap());
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn only_brief_files_are_allowed() {
        assert!(is_brief_file(Path::new("C:/Github/Blog/brief/project.json")));
        assert!(is_brief_file(Path::new("C:/Github/Blog/brief/pages/home.json")));
        assert!(is_brief_file(Path::new("C:/Github/Blog/brief/README.md")));
        assert!(!is_brief_file(Path::new("C:/Github/Blog/src/i18n/landing.ts")), "site code");
        assert!(!is_brief_file(Path::new("C:/Github/Blog/package.json")), "json outside brief");
        assert!(!is_brief_file(Path::new("C:/Github/Blog/brief/../package.json")), "no ..");
        assert!(!is_brief_file(Path::new("C:/Github/Blog/brief/pages/evil.exe")));
        assert!(!is_brief_file(Path::new("C:/Github/Blog/briefcase/x.json")), "a folder merely named like brief");
    }

    #[test]
    fn writes_reads_and_creates_folders() {
        let p = temp_brief("rw").join("pages").join("home.json");
        let m = write_atomic(&p, "{}", Expect::Missing).unwrap();
        let r = read(&p).unwrap();
        assert_eq!((r.contents.as_str(), r.mtime), ("{}", m));
        assert!(!tmp_path(&p).exists(), "temp file cleaned up");
    }

    #[test]
    fn refuses_to_overwrite_a_file_changed_elsewhere() {
        let p = temp_brief("conflict").join("project.json");
        let m = write_atomic(&p, "mine", Expect::Any).unwrap();
        assert!(matches!(write_atomic(&p, "x", Expect::Mtime(m - 5_000)), Err(FileError::Conflict(_))));
        assert_eq!(read(&p).unwrap().contents, "mine");
        write_atomic(&p, "two", Expect::Mtime(m)).unwrap();
        assert_eq!(read(&p).unwrap().contents, "two");
    }

    #[test]
    fn a_new_page_never_replaces_one_that_appeared_meanwhile() {
        let p = temp_brief("missing").join("pages").join("map.json");
        write_atomic(&p, "claude's", Expect::Missing).unwrap();
        assert!(matches!(write_atomic(&p, "mine", Expect::Missing), Err(FileError::Conflict(_))));
        assert_eq!(read(&p).unwrap().contents, "claude's");
    }

    #[test]
    fn a_deleted_file_is_a_conflict_unless_overwriting() {
        let p = temp_brief("gone").join("project.json");
        let m = write_atomic(&p, "one", Expect::Any).unwrap();
        fs::remove_file(&p).unwrap();
        assert!(matches!(write_atomic(&p, "two", Expect::Mtime(m)), Err(FileError::Conflict(_))));
        write_atomic(&p, "two", Expect::Any).unwrap();
    }

    #[test]
    fn lists_only_json_and_a_missing_folder_is_empty() {
        let dir = temp_brief("list").join("pages");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("b.json"), "{}").unwrap();
        fs::write(dir.join("a.json"), "{}").unwrap();
        fs::write(dir.join("notes.txt"), "x").unwrap();
        assert_eq!(list_json(&dir).unwrap(), vec!["a.json", "b.json"]);
        assert_eq!(list_json(&dir.join("nope")).unwrap(), Vec::<String>::new());
    }

    #[test]
    fn reading_a_missing_file_says_not_found() {
        let p = temp_brief("nf").join("project.json");
        assert!(matches!(read(&p), Err(FileError::NotFound(_))));
    }
}
