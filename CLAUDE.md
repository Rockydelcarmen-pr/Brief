# Brief — working rules for Claude

Brief is a desktop app (Tauri 2 + React + TypeScript, like Folio) for planning a site's pages and sections.
It reads and writes `brief/` folders inside other repos (Blog, PROMESA-Visualizer, …). Built by Raquel with Claude.

Same way of working as Folio (`../Folio/CLAUDE.md`): propose before anything structural, record decisions
in `docs/decisions/`, explain the why, keep changes small, say when something is the wrong tool, enforce
decisions in code.

- `src/brief.ts`: the data model and its rules (pure, tested in `brief.test.ts`). Change the file format
  only here, and keep `parsePage`/`parseProject` tolerant of old files.
- `src-tauri/src/brief_files.rs`: the only code that touches disk (safe writes, conflict check, and the rule that
  only `.json`/`.md` inside a `brief` folder can be touched). `src-tauri/src/lib.rs` exposes it as four commands.
- `src/files.ts`: calls those commands. Every write goes through `save()`.
- `src/App.tsx`: loaded state and autosave. Components never write files themselves.
- `scripts/sync-text.mjs`: copies a site's text into built cards; `--check` finds drift (decision 0002).
  Covered by `src/sync-text.test.ts`.
- `src-tauri/src/preview.rs` + `src/components/Preview.tsx`: the preview pane (decision 0005). Only `npm run dev`
  can be run, only in an opened project.
- `site-kit/brief-preview.mjs`: the dev-only plugin that shows unbuilt text edits on a site's dev server
  (decision 0006). Sites keep a copy at `brief/vite-preview.mjs`; edit the master here, then `npm run sync`.
- How to *build* a brief in a site: see that site's `brief/README.md`.

Commands: `npm run tauri dev` · `npm run tauri build` · `npm test` · `cd src-tauri && cargo test` · `npx tsc --noEmit`
