// The dev-only preview hook (site-kit/brief-preview.mjs): run its transform on a tiny fake site, import the
// result, and check your unbuilt edits come out, in both languages, in each place text can live.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
// @ts-expect-error plain JS module without types
import briefPreview from "../site-kit/brief-preview.mjs";
import type { TextPiece } from "./brief";

type Plugin = { configResolved(c: { root: string }): void; transform(code: string, id: string): { code: string } | null };

let site = "";
let n = 0;
const piece = (from: string, key: string, en: string, es: string, extra: Partial<TextPiece> = {}): TextPiece => ({
  from, key, esKey: "", shared: false, en, es, translate: "", ...extra,
});

const FILES: Record<string, string> = {
  "src/i18n.js": `export const home = { en: { title: "Hello", list: [{ name: "One" }] }, es: { title: "Hola", list: [{ name: "Uno" }] } };\n`,
  "src/data.js": `export const ITEMS = [{ title: "First" }];\n`,
  "src/data.es.js": `export const ITEMS = [{ title: "Primero" }];\n`,
  "src/nav.js": `export const DOORS = [{ label: "Guess" }];\nconst DOORS_ES = [{ label: "Adivina" }];\nexport const doorsEs = () => DOORS_ES;\n`,
  "src/links.js": `export const links = { home: "https://a.example" };\n`,
  "src/translate.js": `export const words = { en: { title: "Title" }, es: { title: "Título" } };\n`,
  "src/TCard.jsx": `const t = (en, es) => ({ en, es });\nexport const a = t("Words", "Palabras");\n`,
  "src/Card.jsx": `const t = (en, es) => ({ en, es });\nexport const a = t("Keep me", "Quédate");\nexport const b = t("Read more", "Leer más");\nconst LAWS = [{ n: "Law 1", what: "Did a thing" }];\nconst WHAT_ES = ["Hizo algo"];\nexport const laws = () => [LAWS, WHAT_ES];\n`,
};

/** Transform a file with the plugin, write it as an .mjs next to the fake site, import it. */
async function loadTransformed(plugin: Plugin, rel: string) {
  const res = plugin.transform(FILES[rel], join(site, rel).replace(/\\/g, "/") + "?v=1");
  const out = join(site, `out-${n++}.mjs`);
  writeFileSync(out, res ? res.code : FILES[rel]);
  return import(pathToFileURL(out).href);
}

beforeAll(() => {
  site = mkdtempSync(join(tmpdir(), "brief-preview-"));
  mkdirSync(join(site, "src"), { recursive: true });
  mkdirSync(join(site, "brief", "pages"), { recursive: true });
  for (const [rel, code] of Object.entries(FILES)) writeFileSync(join(site, rel), code);
  const sections = [
    {
      id: "edited",
      status: "needs-changes",
      siteText: [
        piece("src/i18n.js › home", "title", "Hi there", "Hola, hola"),
        piece("src/i18n.js › home", "list.0.name", "Uno! (en)", "¡Uno!"),
        piece("src/data.js › ITEMS", "ITEMS.0.title", "Primary", "Primario"),
        piece("src/nav.js › DOORS", "0.label", "Take a guess", "Adivina ya"),
        piece("src/links.js › links", "home", "https://b.example", "https://b.example", { shared: true }),
        piece("src/Card.jsx › t()", "1", "Keep reading", "Sigue leyendo"),
        piece("src/Card.jsx › const LAWS | WHAT_ES", "LAWS.0.what", "Did a better thing", "Hizo algo mejor", { esKey: "WHAT_ES.0" }),
      ],
    },
    {
      // Waiting for Claude to translate into Spanish: the English edit shows, the Spanish stays as the code has it.
      id: "translating",
      status: "needs-changes",
      siteText: [
        piece("src/translate.js › words", "title", "New English", "stale Spanish", { translate: "es" }),
        piece("src/TCard.jsx › t()", "0", "Fresh words", "old guess", { translate: "es" }),
      ],
    },
    // Built cards are what's on the site already: never applied.
    { id: "built", status: "built", siteText: [piece("src/i18n.js › home", "title", "IGNORED", "IGNORED")] },
  ];
  writeFileSync(join(site, "brief", "pages", "home.json"), JSON.stringify({ sections }));
});
afterAll(() => rmSync(site, { recursive: true, force: true }));

describe("brief-preview", () => {
  const plugin = () => {
    const p = briefPreview() as Plugin;
    p.configResolved({ root: site });
    return p;
  };

  it("sets edited text on a bilingual export, including inside lists", async () => {
    const m = await loadTransformed(plugin(), "src/i18n.js");
    expect(m.home.en.title).toBe("Hi there");
    expect(m.home.es.title).toBe("Hola, hola");
    expect(m.home.es.list[0].name).toBe("¡Uno!");
  });

  it("puts Spanish in the .es twin file and in NAME_ES when that's where it lives", async () => {
    const p = plugin();
    expect((await loadTransformed(p, "src/data.js")).ITEMS[0].title).toBe("Primary");
    expect((await loadTransformed(p, "src/data.es.js")).ITEMS[0].title).toBe("Primario");
    const nav = await loadTransformed(p, "src/nav.js");
    expect(nav.DOORS[0].label).toBe("Take a guess");
    expect(nav.doorsEs()[0].label).toBe("Adivina ya");
  });

  it("sets shared values once", async () => {
    expect((await loadTransformed(plugin(), "src/links.js")).links.home).toBe("https://b.example");
  });

  it("replaces only the edited t() call, and constants in components", async () => {
    const m = await loadTransformed(plugin(), "src/Card.jsx");
    expect(m.a).toEqual({ en: "Keep me", es: "Quédate" });
    expect(m.b).toEqual({ en: "Keep reading", es: "Sigue leyendo" });
    const [laws, es] = m.laws();
    expect(laws[0].what).toBe("Did a better thing");
    expect(laws[0].n).toBe("Law 1");
    expect(es[0]).toBe("Hizo algo mejor");
  });

  it("keeps the site's words for a language waiting to be translated", async () => {
    const p = plugin();
    const m = await loadTransformed(p, "src/translate.js");
    expect(m.words).toEqual({ en: { title: "New English" }, es: { title: "Título" } });
    const c = await loadTransformed(p, "src/TCard.jsx");
    expect(c.a).toEqual({ en: "Fresh words", es: "Palabras" });
  });

  it("leaves files with no edits alone", () => {
    expect(plugin().transform("export const x = 1;", join(site, "src/other.js"))).toBeNull();
  });
});
