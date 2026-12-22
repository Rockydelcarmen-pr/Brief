// brief-preview: shows text you've edited in Brief on the site's own dev server, before Claude builds it
// (Brief decision 0006). Only while running `npm run dev` (apply: "serve"); a build never uses it, and it
// never changes a file: it swaps the words in memory as the dev server loads the site's code.
//
// The master copy is Brief/site-kit/brief-preview.mjs. Each site keeps a copy at brief/vite-preview.mjs,
// which `npm run sync` in Brief keeps identical (and `--check` flags if it isn't). Don't edit the copy.
//
// How: for every card that isn't "built" (you've edited it), each row of siteText says where its words
// live (decision 0004). When the dev server loads that file, this plugin:
//   - replaces the nth t("English", "Español") call with your words, for inline text in components;
//   - adds a few lines at the end of the file that set your words on the exported object or constant.
// When you save in Brief, the plugin tells the dev server those files changed, so the page reloads.
// A box waiting for Claude to translate it (decision 0007) keeps the site's current words until then.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Same pattern as Brief/scripts/sync-text.mjs uses to number t() calls. Keep them identical.
const T_CALL = /\bt\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(["'`])((?:\\.|(?!\3)[^\\])*)\3\s*\)/g;
const slash = (p) => p.replace(/\\/g, "/");
const keyOf = (p) => slash(p).toLowerCase();

export default function briefPreview() {
  let root = process.cwd();
  /** lower-cased file path → { file, tcalls: Map<n, {en, es}>, sets: [{ target, pick, path, value }] } */
  let edits = new Map();

  const entry = (rel) => {
    const file = slash(join(root, rel));
    const k = keyOf(file);
    if (!edits.has(k)) edits.set(k, { file, tcalls: new Map(), sets: [] });
    return edits.get(k);
  };
  const split = (key) => {
    const parts = key.split(".");
    return { target: parts[0], path: parts.slice(1).join(".") };
  };

  function add(raw) {
    // A language waiting for translation: leave it as the code has it (null = keep).
    const piece = { ...raw, en: raw.translate === "en" ? null : raw.en, es: raw.translate === "es" ? null : raw.es };
    const [rel, what] = String(piece.from).split(" › ").map((x) => x.trim());
    if (!rel || !what) return;
    if (what === "t()") {
      entry(rel).tcalls.set(Number(piece.key), { en: piece.en, es: piece.es });
      return;
    }
    if (what.startsWith("const ")) {
      // Constants: the key starts with the constant's name (LAWS.0.what); Spanish may be another one (WHAT_ES.0).
      const e = entry(rel);
      e.sets.push({ ...split(piece.key), pick: "", value: piece.en });
      if (piece.esKey) e.sets.push({ ...split(piece.esKey), pick: "", value: piece.es });
      return;
    }
    // An export. Whole-array exports have keys that start with the export's own name.
    const path = piece.key.startsWith(what + ".") ? piece.key.slice(what.length + 1) : piece.key;
    if (piece.shared) {
      entry(rel).sets.push({ target: what, pick: "", path, value: piece.en });
      return;
    }
    // Where's the Spanish? Same three places sync-text.mjs looks, in the same order.
    const abs = join(root, rel);
    const twinRel = rel.replace(/\.(m?[jt]sx?)$/, ".es.$1");
    if (twinRel !== rel && existsSync(join(root, twinRel))) {
      entry(rel).sets.push({ target: what, pick: "", path, value: piece.en });
      entry(twinRel).sets.push({ target: what, pick: "", path, value: piece.es });
    } else if (existsSync(abs) && new RegExp(`\\bconst ${what}_ES\\b`).test(readFileSync(abs, "utf8"))) {
      entry(rel).sets.push({ target: what, pick: "", path, value: piece.en });
      entry(rel).sets.push({ target: `${what}_ES`, pick: "", path, value: piece.es });
    } else {
      entry(rel).sets.push({ target: what, pick: "en", path, value: piece.en });
      entry(rel).sets.push({ target: what, pick: "es", path, value: piece.es });
    }
  }

  function load() {
    edits = new Map();
    const dir = join(root, "brief", "pages");
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      let page;
      try {
        page = JSON.parse(readFileSync(join(dir, name), "utf8"));
      } catch {
        continue; // half-written or hand-broken file: skip it, the next save fixes it
      }
      for (const s of page.sections ?? []) {
        if (s.status === "built" || !Array.isArray(s.siteText)) continue;
        for (const piece of s.siteText) add(piece);
      }
    }
  }

  return {
    name: "brief-preview",
    apply: "serve",
    enforce: "pre",

    configResolved(config) {
      root = config.root;
      load();
    },

    configureServer(server) {
      const pages = slash(join(root, "brief", "pages")).toLowerCase();
      server.watcher.add(join(root, "brief", "pages"));
      server.watcher.on("all", (_event, file) => {
        const f = keyOf(file);
        if (!f.startsWith(pages) || !f.endsWith(".json")) return;
        const before = [...edits.values()].map((e) => e.file);
        load();
        const touched = new Set([...before, ...[...edits.values()].map((e) => e.file)]);
        // Tell the dev server these code files "changed": it reloads them (running transform below again)
        // and refreshes the page, exactly as if the file had been saved.
        for (const file of touched) server.watcher.emit("change", file);
      });
    },

    transform(code, id) {
      const e = edits.get(keyOf(id.split("?")[0]));
      if (!e) return null;
      let out = code;
      if (e.tcalls.size) {
        let n = 0;
        out = out.replace(T_CALL, (match, q1, en, q2, es) => {
          const mine = e.tcalls.get(n++);
          if (!mine) return match;
          const enCode = mine.en === null ? q1 + en + q1 : JSON.stringify(mine.en); // null: keep the code's words
          const esCode = mine.es === null ? q2 + es + q2 : JSON.stringify(mine.es);
          return `t(${enCode}, ${esCode})`;
        });
      }
      const sets = e.sets.filter((s) => s.value !== null);
      if (sets.length) {
        const lines = sets.map(
          (s) => `  try { __briefSet(${s.target}, ${JSON.stringify(s.pick)}, ${JSON.stringify(s.path)}, ${JSON.stringify(s.value)}); } catch {}`,
        );
        out +=
          "\n\n// ---- brief-preview (dev only): text edited in Brief, not built yet ----\n" +
          "function __briefSet(obj, pick, path, value) {\n" +
          "  let o = pick ? obj?.[pick] : obj;\n" +
          "  const keys = path.split('.');\n" +
          "  for (const k of keys.slice(0, -1)) { if (o == null) return; o = o[k]; }\n" +
          "  if (o != null && typeof o === 'object') o[keys[keys.length - 1]] = value;\n" +
          "}\n" +
          lines.join("\n") +
          "\n";
      }
      return { code: out, map: null };
    },
  };
}
