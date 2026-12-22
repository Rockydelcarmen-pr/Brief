# Brief

A local editor for planning a site's pages and sections in plain words, so Claude can build them.

Brief is a desktop app. Install it from `src-tauri/target/release/bundle/` (the `.msi` or the `-setup.exe`),
then open it from the Start menu.

```sh
npm install
npm run tauri dev     # run the app from source, with live reload
npm run tauri build   # build the installers into src-tauri/target/release/bundle/
npm test              # interface tests (Vitest); Rust tests: cd src-tauri && cargo test
npm run sync -- ../Blog            # copy the site's current text into its brief's built cards
npm run sync -- ../Blog --check    # list cards whose text no longer matches the code
```

1. **Open a project folder** (e.g. `Github\Blog`). Brief remembers it under *Recent*.
2. Pick a page on the left, or **+ New page** (blank, or *in the style of* an existing page).
3. **+ Add section**: *something new*, or *in the style of* one of the site's existing looks.
   Describe what it does, give its text in English and Spanish, say where it sits.
4. It saves by itself into `<project>/brief/`. Then tell Claude: **"build the brief changes"**.
   Claude builds them, marks them *Built* and commits code and brief together.

Built sections show the text that's on the site now, one row per piece with English beside Spanish (copied
from the code by `npm run sync`). Edit any row and the card turns *Needs changes*.

**Preview:** the *Preview* tab on the right shows the real site at the page you're editing (English or Spanish).
*Start the site* runs the site's `npm run dev`; Brief stops it when you close Brief. Text you've edited shows
there right away, before Claude builds it.

**Translate:** hover a text box and click *⇄ Translate from ES/EN* (or *translate all* in the card's header) to
ask Claude for that language. Claude writes the translation into the brief for you to review before it's built.

Statuses: **To build** (new) · **Built** · **Needs changes** (you edited something built) · **Remove from site**.

How and why it works this way: [docs/decisions/0001-brief-editor.md](docs/decisions/0001-brief-editor.md).
