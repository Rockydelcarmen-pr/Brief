# 0007. Translation: you ask in Brief, Claude translates into the brief, you review, then it's built

Status: Accepted (2026-12-22)
Area: a `translate` field on text rows, `translateContent` on sections, the Translate buttons, and step 2 of
each site's `brief/README.md`.

## The problem
Raquel writes in one language and wants the other filled in without doing it by hand.

## Options
### A. Claude translates, as part of working on the brief (chosen)
A Translate button marks a box; Claude writes the translation into the brief; Raquel reviews it in Brief and
in the preview; then it's built. Best quality (keeps her voice and Puerto Rican usage), no cost, no new service.
Not instant.
### B. An online translation service called from Brief
Instant, but needs an account and key, costs per use, sends unpublished text to a third party, and gives
literal translations that miss the site's tone.
### C. The browser engine's built-in offline translation
Not reliably available inside an app window yet.

## Decision
A. B can be added later behind the same button if instant translation becomes important.

## How it works (and where it's enforced)
- Each row has `translate: "" | "en" | "es"`: the language to translate *into*. Sections have
  `translateContent` the same way for new text. Shared rows (one value for both languages) can't be marked.
  Parsing ignores anything else (`parsePiece`, tested).
- Asking for a translation on a built card turns it *Needs changes*, like any edit (tested).
- In the preview, a box waiting for translation keeps the site's current words, so you never see a stale
  half-translation (`site-kit/brief-preview.mjs`, tested).
- The page header shows how many translations a page is waiting on (`translationsWaiting`, tested).
- Claude's steps: each site's `brief/README.md`, step 2. Translations go into the brief and are reviewed
  before building; they're never built in the same pass they're written.
