#!/usr/bin/env node
// Copies the text that's on a site right now into its brief's section cards, so you can read and edit it in Brief.
//
//   node scripts/sync-text.mjs ../Blog            copy text from the code into every *built* card
//   node scripts/sync-text.mjs ../Blog --check    change nothing; list built cards whose text no longer matches the code
//
// Why: the cards hold a copy of the site's words. A copy can drift (the code changes, the card doesn't).
// This script is how the copy is refreshed, and --check is how drift is caught (decision 0002).
// Only cards with status "built" are touched: a card you've edited (needs-changes) is never overwritten.
//
// A card's `textLivesIn` says where its words are. One or more refs joined by " + ":
//   src/i18n/landing.ts › landing › heroLine1, heroLine2   an export; optional keys (dots/numbers go deeper: orgs.0.name)
//   src/data/promesa.js › SCENARIOS                          English here, Spanish from promesa.es.js (same export)
//   src/nav.js › DOORS                                       Spanish from DOORS_ES in the same file, even if not exported
//   src/components/Ledger.jsx › t()                          inline t("English", "Español") pairs in a component
//   src/components/GuessIntro.jsx › const LAWS | WHAT_ES     plain constants inside a component (English | Spanish)
// Anything without " › " is just a note and is left alone.

import { existsSync, readFileSync, writeFileSync, unlinkSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { parsePage, parseProject, toJson } from "../src/brief.ts";

const args = process.argv.slice(2);
const check = args.includes("--check");
const root = resolve(args.find((a) => !a.startsWith("--")) ?? ".");
const briefDir = join(root, "brief");
if (!existsSync(join(briefDir, "project.json"))) {
  console.error(`No brief at ${briefDir}. Pass the site's folder, e.g. node scripts/sync-text.mjs ../Blog`);
  process.exit(2);
}

// Vite lets sites import "./i18n" without an extension; Node doesn't. Try the usual extensions, as Vite would.
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (!spec.startsWith(".") || /\.[a-z]+$/i.test(spec)) throw e;
      for (const ext of [".js", ".ts", ".jsx", ".tsx", ".mjs", "/index.js", "/index.ts"]) {
        try {
          return next(spec + ext, ctx);
        } catch {
          // try the next one
        }
      }
      throw e;
    }
  },
});

// Some sites' text modules touch the browser when loaded (language detection). Give them a harmless stand-in.
const stub = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
stub("window", { location: { search: "" }, addEventListener() {}, removeEventListener() {} });
stub("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
stub("document", { documentElement: { dataset: {} }, title: "" });

// ---------- reading text out of the code ----------

const SKIP_KEYS = new Set(["id", "key", "tone", "img", "icon", "slug"]); // identifiers, not words
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const modCache = new Map();
const load = async (abs) => {
  if (!modCache.has(abs)) modCache.set(abs, await import(pathToFileURL(abs).href));
  return modCache.get(abs);
};

/** English and Spanish values of an export (or one value for both, when the data isn't per-language). */
async function exportValue(rel, name) {
  const abs = join(root, rel);
  const mod = await load(abs);
  if (!(name in mod)) throw new Error(`${rel} has no export "${name}"`);
  const v = mod[name];
  if (isObj(v) && "en" in v && "es" in v) return { en: v.en, es: v.es };
  const twin = abs.replace(/\.(m?[jt]s)$/, ".es.$1");
  if (twin !== abs && existsSync(twin)) {
    const t = await load(twin);
    if (name in t) return { en: v, es: t[name] };
  }
  const src = readFileSync(abs, "utf8");
  if (new RegExp(`\\bconst ${name}_ES\\b`).test(src)) {
    // NAME_ES exists but isn't exported: load a temporary copy (next to the original, so its imports work) that exports it.
    const tmp = abs.replace(/(\.[mc]?[jt]s)$/, ".brief-sync-tmp$1");
    writeFileSync(tmp, src + `\nexport { ${name}_ES as __BRIEF_ES__ };\n`);
    try {
      return { en: v, es: (await import(pathToFileURL(tmp).href)).__BRIEF_ES__ };
    } finally {
      unlinkSync(tmp);
    }
  }
  return { both: v };
}

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/** [path, text] for every string in a value (numbers and flags are settings, not words). */
function leaves(value, prefix, out = []) {
  if (typeof value === "string") out.push([prefix, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => leaves(v, prefix ? `${prefix}.${i}` : String(i), out));
  else if (isObj(value))
    for (const [k, v] of Object.entries(value)) if (!SKIP_KEYS.has(k)) leaves(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

const unquote = (q, body) => {
  if (q === "`") return body;
  try {
    return JSON.parse(`"${body.replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"')}"`);
  } catch {
    return body;
  }
};

/** Inline t("English", "Español") pairs, in order. Kept in step with site-kit/brief-preview.mjs (same pattern). */
const T_CALL = /\bt\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(["'`])((?:\\.|(?!\3)[^\\])*)\3\s*\)/g;
function tPairs(rel) {
  const src = readFileSync(join(root, rel), "utf8");
  const out = [...src.matchAll(T_CALL)].map((m, i) => ({ key: String(i), en: unquote(m[1], m[2]), es: unquote(m[3], m[4]) }));
  if (out.length === 0) throw new Error(`${rel} has no t("…", "…") text`);
  return out;
}

/** A constant written as a plain literal inside a component: const NAME = [ … ]; */
function constValue(rel, name) {
  const src = readFileSync(join(root, rel), "utf8");
  const start = src.search(new RegExp(`\\bconst ${name}\\s*=\\s*[\\[{]`));
  if (start < 0) throw new Error(`${rel} has no "const ${name} = [ … ]"`);
  let i = src.indexOf("=", start) + 1;
  while (/\s/.test(src[i])) i++;
  const open = i;
  let depth = 0, quote = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") if (--depth === 0) break;
  }
  try {
    return new Function(`return (${src.slice(open, i + 1)});`)();
  } catch {
    throw new Error(`const ${name} in ${rel} isn't a plain list or object, so it can't be read`);
  }
}

const usedKeys = new Map(); // "file › EXPORT" → keys cards point at, to report text no card covers

const piece = (from, key, esKey, shared, en, es) => ({ from, key, esKey, shared, en, es, translate: "" });

/** All the text for one card, as rows: one per piece of text, English beside Spanish. */
async function sectionText(textLivesIn) {
  const refs = textLivesIn.split(" + ").map((r) => r.split(" › ").map((x) => x.trim()));
  const rows = [];
  for (const [rel, what, keyList] of refs) {
    const from = `${rel} › ${what}`;
    if (what === "t()") {
      for (const p of tPairs(rel)) rows.push(piece(from, p.key, "", false, p.en, p.es));
    } else if (what.startsWith("const ")) {
      // A constant in a component, with the Spanish in a second constant (e.g. LAWS | WHAT_ES).
      const [enName, esName] = what.slice(6).split("|").map((x) => x.trim());
      const enVal = constValue(rel, enName);
      const esVal = esName ? constValue(rel, esName) : null;
      const enRows = leaves(enVal, enName);
      const esFor = new Map(); // English key → [Spanish key, text]
      if (Array.isArray(enVal) && Array.isArray(esVal)) {
        esVal.forEach((esItem, i) => {
          if (typeof esItem !== "string") return;
          // Pair the Spanish string with the longest English string of the same item (its main text).
          const mine = enRows.filter(([k]) => k === `${enName}.${i}` || k.startsWith(`${enName}.${i}.`));
          const main = mine.sort((x, y) => y[1].length - x[1].length)[0];
          if (main) esFor.set(main[0], [`${esName}.${i}`, esItem]);
        });
      }
      for (const [k, v] of enRows) {
        const [esKey, es] = esFor.get(k) ?? ["", ""];
        rows.push(piece(from, k, esKey, false, v, es));
      }
    } else {
      const keys = keyList ? keyList.split(",").map((k) => k.trim()).filter(Boolean) : null;
      const val = await exportValue(rel, what);
      const id = from;
      if (!usedKeys.has(id)) usedKeys.set(id, { val, keys: new Set() });
      if (keys) for (const k of keys) usedKeys.get(id).keys.add(k.split(".")[0]);
      else usedKeys.get(id).keys.add("*");
      const pick = (v) => (keys ? keys.flatMap((k) => leaves(getPath(v, k), k)) : leaves(v, Array.isArray(v) ? what : ""));
      if ("both" in val) {
        for (const [k, v] of pick(val.both)) rows.push(piece(from, k, "", true, v, v));
      } else {
        const es = new Map(pick(val.es));
        for (const [k, v] of pick(val.en)) rows.push(piece(from, k, "", false, v, es.get(k) ?? ""));
      }
    }
  }
  return rows;
}

// ---------- run ----------

const synced = (tl) => tl.includes(" › ");
let changed = 0, drift = 0, skipped = 0, errors = 0;
const projectFile = join(briefDir, "project.json");
const project = parseProject(JSON.parse(readFileSync(projectFile, "utf8")));
const pagesDir = join(briefDir, "pages");

for (const file of readdirSync(pagesDir).filter((f) => f.endsWith(".json")).sort()) {
  const path = join(pagesDir, file);
  const before = readFileSync(path, "utf8");
  const { page } = parsePage(JSON.parse(before), file);
  page.slug = file.replace(/\.json$/, "");
  for (const s of page.sections) {
    if (!synced(s.textLivesIn)) continue;
    let text;
    try {
      text = await sectionText(s.textLivesIn);
    } catch (e) {
      console.error(`  ✗ ${file} · ${s.name}: ${e.message}`);
      errors++;
      continue;
    }
    // Same rows, and no leftover text blocks from the old format (decision 0004).
    const same = JSON.stringify(text) === JSON.stringify(s.siteText) && !s.content.en && !s.content.es;
    if (same) continue;
    if (s.status !== "built") {
      skipped++; // your edits waiting to be built: never overwrite them
      continue;
    }
    if (check) {
      console.log(`  ≠ ${file} · ${s.name}: card text differs from the code`);
      drift++;
    } else {
      s.siteText = text;
      s.content = { en: "", es: "" };
      changed++;
    }
  }
  if (!check) {
    const after = toJson(page);
    if (after !== before) writeFileSync(path, after);
  }
}

// The site's copy of the preview hook (decision 0006) must match Brief's master copy.
const kit = join(import.meta.dirname, "..", "site-kit", "brief-preview.mjs");
const hookCopy = join(briefDir, "vite-preview.mjs");
if (existsSync(hookCopy)) {
  const lf = (t) => t.replace(/\r\n/g, "\n");
  if (lf(readFileSync(kit, "utf8")) !== lf(readFileSync(hookCopy, "utf8"))) {
    if (check) {
      console.log("  ≠ brief/vite-preview.mjs differs from Brief/site-kit/brief-preview.mjs (run npm run sync)");
      drift++;
    } else {
      writeFileSync(hookCopy, readFileSync(kit, "utf8"));
      console.log("Updated brief/vite-preview.mjs from Brief/site-kit.");
    }
  }
}

// Text in the code that no card points at (only for exports whose cards list keys).
const uncovered = [];
for (const [id, { val, keys }] of usedKeys) {
  if (keys.has("*")) continue;
  const sample = "both" in val ? val.both : val.en;
  if (!isObj(sample)) continue;
  const missing = Object.keys(sample).filter((k) => !keys.has(k) && !SKIP_KEYS.has(k));
  if (missing.length) uncovered.push(`  ${id}: ${missing.join(", ")}`);
}

if (!check && (changed > 0 || !project.textSyncedFrom)) {
  let commit = "no git";
  try {
    commit = execFileSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const dirty = execFileSync("git", ["-C", root, "status", "--porcelain", "--", "src"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (dirty) commit += " + uncommitted changes in src/";
  } catch {
    // not a git repo
  }
  project.textSyncedFrom = `${commit}, ${new Date().toISOString().slice(0, 10)}`;
  writeFileSync(projectFile, toJson(project));
}

console.log(
  check
    ? `${drift} built card(s) out of step with the code${skipped ? `, ${skipped} with edits waiting to be built` : ""}.`
    : `Updated ${changed} card(s)${skipped ? `; left ${skipped} with edits waiting to be built` : ""}. Synced from ${project.textSyncedFrom}.`,
);
if (uncovered.length) console.log(`Text in the code no card points at (add it to a card's textLivesIn if it should be editable):\n${uncovered.join("\n")}`);
if (errors) console.log(`${errors} card(s) couldn't be read; see ✗ above.`);
process.exit(errors || (check && drift) ? 1 : 0);
