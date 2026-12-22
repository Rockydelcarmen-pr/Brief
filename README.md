# Brief

A local editor for planning a site's pages and sections in plain words, so Claude can build them.

```sh
npm install
npm run dev      # opens http://localhost:1430 in your browser (use Edge or Chrome)
npm test
npm run sync -- ../Blog            # copy the site's current text into its brief's built cards
npm run sync -- ../Blog --check    # list cards whose text no longer matches the code
```

1. **Open a project folder** (e.g. `Github\Blog`). The browser asks once for permission.
2. Pick a page on the left, or **+ New page** (blank, or *in the style of* an existing page).
3. **+ Add section**: *something new*, or *in the style of* one of the site's existing looks.
   Describe what it does, give its text in English and Spanish, say where it sits.
4. It saves by itself into `<project>/brief/`. Then tell Claude: **"build the brief changes"**.
   Claude builds them, marks them *Built* and commits code and brief together.

Built sections show the text that's on the site now (copied from the code by `npm run sync`). Edit it there
and the card turns *Needs changes*; keep the `key:` at the start of each line, it says where the words go.

Statuses: **To build** (new) · **Built** · **Needs changes** (you edited something built) · **Remove from site**.

How and why it works this way: [docs/decisions/0001-brief-editor.md](docs/decisions/0001-brief-editor.md).
