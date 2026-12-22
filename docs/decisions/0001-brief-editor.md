# 0001. A local brief editor whose files live in each site's repo

Status: Accepted (2026-12-21). The "never duplicates the site's text" rule is superseded by 0002; "where it runs" is superseded by 0003.
Area: the whole app, and the `brief/` folder in each site (Blog, PROMESA-Visualizer, later the electoral map)

## The problem
Raquel wants to plan pages and sections for her sites herself: add pages, add sections, describe what a
section should *do* ("a map that floats up when the cursor rests on it"), give its exact text and where it
sits, and have Claude build it and commit it. Until now this happened in chat or in one-off drafts
(`Blog/drafts/*.md`, the "build brief" behind the AI regulation page), which have no structure, no status
and no record of what changed.

## Options
### A. Text files only (Markdown in each repo)
Good: no app at all. Bad: no structure (sections, placement, status), easy to drift, nothing visual.

### B. A ready-made CMS (Keystatic, TinaCMS, Decap)
Good: maintained by others. Bad: they edit *content* for sections a developer already built. They can't hold
"describe a behavior you want built", which is the main point here. One install per site.

### C. A custom brief editor (chosen)
A small local web app with pages, section cards (name, style, what it does, text EN/ES, placement, sources,
notes, status) and a layout sketch. Good: fits exactly; one app for every site. Bad: we maintain it.

Sub-choices:
- *(Superseded by 0003: Brief is now a Tauri desktop app.)* **Where it runs:** local Vite + React web app in Edge, using the browser's File System Access API to
  read and write a folder you pick. *Not* Tauri (installer and build step per change, not needed yet) and
  *not* inside Folio (a writing app; mixing in a site planner makes both harder to maintain).
- **Where the data lives:** in each site's repo, `brief/project.json` + `brief/pages/<slug>.json`. So the
  brief is versioned and committed with the code it describes, and `git diff brief/` is the change list.
- **Format:** JSON, one file per page, 2-space, fixed key order. Markdown was nicer to read, but the app
  would have to rewrite it without mangling hand edits.

## Decision
C, as above. Revisit if: Raquel wants it as a desktop app (wrap the same code in Tauri), or a site's
content outgrows "words in i18n files" (then a real CMS might sit beside the brief, not replace it).

## The rules (and where they're enforced)
- **Status flow:** requested → built; editing a built section's name/style/does/text/area/placement/sources
  turns it to needs-changes; deleting something built marks it `remove` instead of losing it.
  Enforced in `src/brief.ts` (`editSection`, `editPage`, `removeSection`), tested in `brief.test.ts`.
- *(Superseded by 0002.)* **The brief never duplicates the site's text.** Built sections point to where their words live
  (`textLivesIn`); `content` holds only new or replacement wording. When Claude builds it, the words move into
  the site's i18n files and `content` is cleared. Otherwise two copies drift apart.
- **"In the style of"** reuses an existing component listed in `project.json` `styles`, so new sections
  match the site. A new page can be modeled on an existing one (its sections are copied with empty words).
- **Never overwrite Claude's edits.** Before each save the app compares the file's last-modified time with
  when it read it; if it changed, it stops and asks (`src/files.ts` `save`). It reloads from disk when the
  window regains focus, but only if nothing is waiting to be saved.
- **Reading never crashes** on hand-edited files: missing fields get defaults and are reported
  (`parsePage`, tested).
- **Safe writes:** the browser's `createWritable()` writes to a temporary file and swaps it in on close.

## What changes in the code
New project `Github/Brief`. New `brief/` folders (with a README for Claude on how to build a brief) in
`Blog` and `PROMESA-Visualizer`, pre-filled from the current code with every page and section marked built.
