# Decisions

Each file records one structural decision about Brief: the problem, the options, what we chose and why.
Same format and statuses as Folio's (`Folio/docs/decisions/README.md`): **Proposed**, **Accepted**,
**Superseded by NNNN**.

| # | Decision | Status |
|---|---|---|
| [0001](0001-brief-editor.md) | A local brief editor whose files live in each site's repo | Accepted (text rule replaced by 0002; where it runs replaced by 0003) |
| [0002](0002-cards-hold-the-site-text.md) | Cards hold a copy of the site's text, kept in step by a script | Accepted (line format replaced by 0004) |
| [0003](0003-desktop-app.md) | Brief is a desktop app (Tauri), like Folio | Accepted |
| [0004](0004-text-as-rows.md) | Site text as rows, English beside Spanish | Accepted |
| [0005](0005-preview-pane.md) | A preview pane showing the real site | Accepted |
| [0006](0006-live-text-in-preview.md) | Edited text shows in the preview before it's built | Accepted |
| [0007](0007-translation-requests.md) | Translation: ask in Brief, Claude translates into the brief, you review | Accepted |
