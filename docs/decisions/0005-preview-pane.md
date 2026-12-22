# 0005. A preview pane showing the real site

Status: Accepted (2026-12-22)
Area: the right column of the page editor; `src-tauri/src/preview.rs`; `previewEn`/`previewEs` in project.json.

## The problem
Raquel wanted to see what a page looks like while she edits its brief, without switching to a browser.

## Options
### A. A drawn mock-up of the site inside Brief
Brief would draw each section in the site's style. Always a stand-in, never exactly right, and a lot of work
per style. Could mislead.
### B. The real site, from its own dev server, in a frame (chosen)
Brief starts `npm run dev` in the project and shows the page at its route. It's exactly what a browser
shows, and the site reloads itself when its code changes (so after Claude builds, you see it).

## Decision
B. Described-but-unbuilt behaviors can't be previewed by either option; B is exact for everything built.

## How it works (and where it's enforced)
- Right column has two tabs: **Sketch** (the layout boxes) and **Preview** (the site, EN/ES switch).
- Address per project: `previewEn`/`previewEs` with `{route}` for the page's route (`previewUrl` in
  `src/brief.ts`, tested). Blog: `http://localhost:4321{route}` / `…/es{route}`. PROMESA:
  `http://localhost:5173/?lang=en{route}` / `?lang=es`.
- **Brief can run only `npm run dev`**, only in a folder you've opened that has `brief/project.json`
  (`preview_start` in `src-tauri/src/lib.rs`). Nothing else can be passed in.
- The readiness check only connects to this computer's own addresses (`local_host_port`, tested).
- Brief stops the servers it started when you press Stop or close Brief (and the whole process tree,
  since npm starts node). A server you started yourself in a terminal is used but never stopped.
- The window's security policy allows frames only from `http://localhost:*` / `http://127.0.0.1:*`.
