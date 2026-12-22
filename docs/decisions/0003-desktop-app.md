# 0003. Brief is a desktop app (Tauri), like Folio

Status: Accepted (2026-12-22)
Area: how Brief runs and reaches files. Replaces 0001's "where it runs" (a web page in Edge using the
browser's File System Access API); the rest of 0001 and all of 0002 stand.

## The problem
Brief only ran while `npm run dev` was going in a terminal. Raquel wants it installed: its own window,
Start menu entry and icon, no terminal.

## Options
### A. Installable web app (PWA)
Smallest change; the same browser folder access. But it still lives inside the browser's model, and
updates depend on hosting the app somewhere.

### B. Tauri desktop app (chosen)
A real Windows installer, same stack as Folio. Disk access moves into the Rust shell. More work, a build
per release, but it's a real app, consistent with Folio, and later it can run things a browser can't
(for example the text sync from a button).

## Decision
B. Raquel chose a desktop app.

## How it works (and where it's enforced)
- **All disk access is in Rust** (`src-tauri/src/brief_files.rs`), reached through four commands:
  `brief_read`, `brief_write`, `brief_list`, `brief_remove` (`src-tauri/src/lib.rs`). The window has no
  direct file permissions (`capabilities/default.json`: only core and the folder picker).
- **Two rules on every command:** the path must be inside a folder you picked (Tauri's file scope;
  `tauri-plugin-persisted-scope` remembers it across restarts), and it must be a `.json`/`.md` file inside a
  `brief` folder, with no `..`. So Brief can never write a site's code. Tested in `brief_files.rs`.
- **Crash-safe writes** (temp file, then rename) and the **conflict check** now happen in Rust right before
  the rename. A new page must not already exist (so a page Claude just created isn't overwritten).
  Tested in `brief_files.rs`.
- Recent folders are a list of paths in the app's local storage. If access to one wasn't remembered,
  Brief opens the picker in that folder.
- In a plain browser (`npm run dev`), the interface says it needs the desktop app instead of failing.

## What changes in the code
New `src-tauri/`. `src/files.ts` calls the commands instead of the browser API; `Home.tsx` uses the
desktop folder picker. Build with `npm run tauri build`; installers land in
`src-tauri/target/release/bundle/` (ARM64 on this PC).
