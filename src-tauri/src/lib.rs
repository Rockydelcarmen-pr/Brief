// The desktop shell. It opens the window and offers the interface four file commands, each checked
// against the two rules in brief_files.rs. There's no other app logic here.

mod brief_files;

use brief_files::{Expect, FileError, ReadResult};
use std::path::Path;
use tauri::Manager;
use tauri_plugin_fs::FsExt;

/// Rule 1 (inside a folder you picked) plus rule 2 (a brief file / folder).
fn check(app: &tauri::AppHandle, path: &Path, dir: bool) -> Result<(), FileError> {
    let shape_ok = if dir { brief_files::is_brief_dir(path) } else { brief_files::is_brief_file(path) };
    if !shape_ok {
        return Err(FileError::NotAllowed(format!("Brief only works inside a project's brief folder: {}", path.display())));
    }
    if !app.fs_scope().is_allowed(path) {
        return Err(FileError::NotAllowed(format!("Brief hasn't been given access to {}. Open the project folder again.", path.display())));
    }
    Ok(())
}

#[tauri::command]
fn brief_read(app: tauri::AppHandle, path: String) -> Result<ReadResult, FileError> {
    let p = Path::new(&path);
    check(&app, p, false)?;
    brief_files::read(p)
}

/// `expected_mtime`: the time Brief last saw the file. `must_be_new`: it must not exist yet.
/// Neither: write regardless.
#[tauri::command]
fn brief_write(
    app: tauri::AppHandle,
    path: String,
    contents: String,
    expected_mtime: Option<u64>,
    must_be_new: bool,
) -> Result<u64, FileError> {
    let p = Path::new(&path);
    check(&app, p, false)?;
    let expect = match (must_be_new, expected_mtime) {
        (true, _) => Expect::Missing,
        (false, Some(m)) => Expect::Mtime(m),
        (false, None) => Expect::Any,
    };
    brief_files::write_atomic(p, &contents, expect)
}

#[tauri::command]
fn brief_list(app: tauri::AppHandle, dir: String) -> Result<Vec<String>, FileError> {
    let p = Path::new(&dir);
    check(&app, p, true)?;
    brief_files::list_json(p)
}

#[tauri::command]
fn brief_remove(app: tauri::AppHandle, path: String) -> Result<(), FileError> {
    let p = Path::new(&path);
    check(&app, p, false)?;
    brief_files::remove(p)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // First: a second launch just brings the open window forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_fs::init())
        // Remembers the folders you've picked, so recent projects open after a restart. After fs.
        .plugin(tauri_plugin_persisted_scope::init())
        // Picking a folder with { directory: true, recursive: true } adds it to the file scope.
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![brief_read, brief_write, brief_list, brief_remove])
        .run(tauri::generate_context!())
        .expect("error while running Brief");
}
