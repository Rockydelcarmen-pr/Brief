# 0006. Edited text shows in the preview before it's built

Status: Accepted (2026-12-22)
Area: `site-kit/brief-preview.mjs`, its copy in each site (`brief/vite-preview.mjs`), and one line in each
site's Vite/Astro config.

## The problem
With the preview pane (0005), you see the site as it's built. But text you've just edited in Brief only
appears after Claude builds it, so you can't see your wording in the real layout while you write it.

## Options
### A. Brief writes your edits into the site's text files
Instant and simple, but then Brief edits site code (decision 0003 says it never does), and unreviewed text
would sit in the real files.
### B. A dev-only plugin that swaps the words in memory (chosen)
Each site's dev server loads a small Vite plugin. For every card you've edited (not "built"), it replaces
those rows' words as the site's code is loaded, in memory only. When Brief saves, it tells the dev server
the affected files changed, so the page reloads.

## Decision
B. Nothing on disk changes, a build never uses it (`apply: "serve"`), and once Claude builds the edit and
marks the card built, the plugin stops applying it because the code now says the same thing.

## How it works (and where it's enforced)
- Places text can live, same as sync-text: an export (`{ en, es }` object, a `.es` twin file, or a
  `NAME_ES` constant), inline `t("…", "…")` calls (the nth call, same pattern as sync-text), and constants
  in components (`LAWS | WHAT_ES`). Tested on a fake site in `src/brief-preview.test.ts`.
- The master copy is `site-kit/brief-preview.mjs`. Sites keep an identical copy at `brief/vite-preview.mjs`
  (a relative import, so the site never depends on Brief's folder being next to it, e.g. on Vercel).
  `npm run sync` updates the copy; `--check` fails if it differs.
- Verified on the blog: an unbuilt edit appears on the dev server, updates within seconds of saving, and
  `astro build` output still has the old text.
