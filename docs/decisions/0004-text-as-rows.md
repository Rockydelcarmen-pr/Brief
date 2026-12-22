# 0004. Site text as rows, English beside Spanish

Status: Accepted (2026-12-22)
Area: how a card stores and shows the site's words. Replaces the "one `key: text` line each" format in 0002;
the rest of 0002 (copy kept in step by the sync script, `--check` for drift) stands.

## The problem
0002 stored a card's site text as one block per language, every line starting with a code label
(`orgs.0.name: …`) and `## src/i18n/landing.ts › landing` headers between files. Raquel found it hard to read:
the code labels were mixed in with the words.

## Options
### A. Keep the blocks, tidy them on screen
Read the labels back out of the text to show them nicely. Fragile: a multi-line value or a stray colon
breaks it, and the stored file stays hard to read.

### B. Store the text as rows (chosen)
`siteText`: a list of pieces, each `{ from, key, esKey, shared, en, es }`. The card shows one row per piece:
a friendly name made from the key ("Organizations 1 · name"), the English, the Spanish. Code locations are
folded away under "Where this lives in the code".

## Decision
B. Each edited row says exactly where it goes, with no labels for anyone to keep intact.

## The rules (and where they're enforced)
- `content` is only for new words you write; the site's words are `siteText`. Sync writes `siteText` for
  built cards and clears leftover `content` blocks (`scripts/sync-text.mjs`, tested in `sync-text.test.ts`).
- Editing a row of a built card turns it *Needs changes* (`siteText` is a build field; tested in `brief.test.ts`).
- Friendly names come from `pieceLabel`/`groupTitle` in `src/brief.ts` (tested). Shorthand like `cta`, `ph`,
  `href` is spelled out from a small word list there.
- Constants with the Spanish in a second constant (`LAWS | WHAT_ES`) pair each Spanish string with the
  longest English string of the same item; anything unpaired shows "—" for Spanish.
