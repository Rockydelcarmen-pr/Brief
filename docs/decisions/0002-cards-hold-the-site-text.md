# 0002. Cards hold a copy of the site's text, kept in step by a script

Status: Accepted (2026-12-22). The one-line-per-key text format is superseded by 0004 (rows).
Area: section cards' `content`, `scripts/sync-text.mjs`. Replaces the "the brief never duplicates the site's
text" rule in 0001; the rest of 0001 stands.

## The problem
0001 kept built sections' text boxes empty and only pointed at the file where the words live, so the two could
never disagree. In practice Raquel wants to read and edit a section's words *in* Brief, next to what it does
and where it sits, without opening the code.

## Options
### A. Keep 0001 (pointer only)
No drift possible. But you can't see or edit existing text in Brief, which defeats the purpose.

### B. Copy the text in once
Simple. But the copy goes stale silently the first time the code's text changes, and a stale card is worse
than none: an edit made to old wording gets built over newer wording.

### C. Copy it in with a script that can refresh and check it (chosen)
Each card's `textLivesIn` is an exact pointer (`src/i18n/landing.ts › landing › heroLine1, heroLine2`).
`scripts/sync-text.mjs` reads the real text from the code (it imports the site's own text modules, so
nothing is re-typed) and writes it into the card, one `key: text` line each, English and Spanish.
`--check` changes nothing and fails if any built card differs from the code.

## Decision
C. The code stays the source of truth (it's what ships); the card is a readable, editable copy.

## The rules (and where they're enforced)
- Sync only overwrites cards whose status is `built`. A card you've edited (`needs-changes`) is never
  overwritten. Tested in `src/sync-text.test.ts`.
- After building, Claude runs the sync, and `--check` must report 0 before committing (each site's
  `brief/README.md`). Drift is caught by `--check`, tested.
- The `key:` label on each line tells Claude where an edited line goes back in the code.
- `project.json` `textSyncedFrom` records the commit the text was copied from.
- Text in the code that no card points at is listed by the script, so new text doesn't go missing from the brief.

Revisit if syncing by hand becomes a chore (then run `--check` in a git pre-commit hook in each site).
