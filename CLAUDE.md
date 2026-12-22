# Brief — working rules for Claude

Brief is a local web app (Vite + React + TypeScript) for planning a site's pages and sections. It reads and
writes `brief/` folders inside other repos (Blog, PROMESA-Visualizer, …) through the browser's File System
Access API. Built by Raquel with Claude.

Same way of working as Folio (`../Folio/CLAUDE.md`): propose before anything structural, record decisions
in `docs/decisions/`, explain the why, keep changes small, say when something is the wrong tool, enforce
decisions in code.

- `src/brief.ts`: the data model and its rules (pure, tested in `brief.test.ts`). Change the file format
  only here, and keep `parsePage`/`parseProject` tolerant of old files.
- `src/files.ts`: all disk access. Every write goes through `save()` and its conflict check.
- `src/App.tsx`: loaded state and autosave. Components never write files themselves.
- `scripts/sync-text.mjs`: copies a site's text into built cards; `--check` finds drift (decision 0002).
  Covered by `src/sync-text.test.ts`.
- How to *build* a brief in a site: see that site's `brief/README.md`.

Commands: `npm run dev` · `npm test` · `npx tsc --noEmit`
