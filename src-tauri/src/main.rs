// Prevents an extra console window on Windows in release. Don't remove.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    brief_lib::run()
}
