// Runs scripts/sync-text.mjs against a tiny fake site in a temp folder.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newPage, newSection, toJson, type Page, type Project } from "./brief";

const script = join(import.meta.dirname, "..", "scripts", "sync-text.mjs");
let site = "";

const run = (...args: string[]) => {
  try {
    return { code: 0, out: execFileSync(process.execPath, ["--no-warnings", script, site, ...args], { encoding: "utf8" }) };
  } catch (e) {
    const err = e as { status: number; stdout: string };
    return { code: err.status, out: err.stdout };
  }
};
const readPage = (): Page => JSON.parse(readFileSync(join(site, "brief", "pages", "home.json"), "utf8"));
const writePage = (p: Page) => writeFileSync(join(site, "brief", "pages", "home.json"), toJson(p));

beforeAll(() => {
  site = mkdtempSync(join(tmpdir(), "brief-sync-"));
  mkdirSync(join(site, "src"), { recursive: true });
  mkdirSync(join(site, "brief", "pages"), { recursive: true });
  writeFileSync(join(site, "package.json"), '{ "type": "module" }');
  writeFileSync(
    join(site, "src", "text.ts"),
    `export const home = { en: { title: "Hello", body: "Line one", extra: "x" }, es: { title: "Hola", body: "Línea uno", extra: "x" } };\n`,
  );
  writeFileSync(join(site, "src", "Card.jsx"), `const L = () => <p>{t("Read more", "Leer más")}</p>;\n`);
  const project: Project = { version: 1, name: "Test", site: "", textSyncedFrom: "", previewEn: "", previewEs: "", styles: [], pageOrder: ["home"] };
  writeFileSync(join(site, "brief", "project.json"), toJson(project));
  const page = newPage("Home", [], null);
  const a = { ...newSection(null), id: "a", status: "built" as const, textLivesIn: "src/text.ts › home › title, body" };
  const b = { ...newSection(null), id: "b", status: "built" as const, textLivesIn: "src/Card.jsx › t()" };
  writePage({ ...page, sections: [a, b] });
});
afterAll(() => rmSync(site, { recursive: true, force: true }));

describe("sync-text", () => {
  it("copies the code's text into built cards as rows, English beside Spanish", () => {
    const p = readPage();
    p.sections[0].content = { en: "old text block", es: "" }; // the pre-0004 format gets cleared
    writePage(p);
    expect(run().code).toBe(0);
    const [a, b] = readPage().sections;
    const from = "src/text.ts › home";
    expect(a.siteText).toEqual([
      { from, key: "title", esKey: "", shared: false, en: "Hello", es: "Hola", translate: "" },
      { from, key: "body", esKey: "", shared: false, en: "Line one", es: "Línea uno", translate: "" },
    ]);
    expect(a.content).toEqual({ en: "", es: "" });
    expect(b.siteText).toEqual([{ from: "src/Card.jsx › t()", key: "0", esKey: "", shared: false, en: "Read more", es: "Leer más", translate: "" }]);
    expect(JSON.parse(readFileSync(join(site, "brief", "project.json"), "utf8")).textSyncedFrom).not.toBe("");
  });

  it("reports text in the code that no card points at", () => {
    expect(run("--check").out).toContain("src/text.ts › home: extra");
  });

  it("--check catches a built card that drifted from the code, and fails", () => {
    const p = readPage();
    p.sections[0].siteText[0].en = "Stale";
    writePage(p);
    const r = run("--check");
    expect(r.code).toBe(1);
    expect(r.out).toContain("1 built card(s) out of step");
  });

  it("never overwrites a card with edits waiting to be built", () => {
    const p = readPage();
    p.sections[0].status = "needs-changes";
    p.sections[0].siteText[0].en = "My new title";
    writePage(p);
    run();
    expect(readPage().sections[0].siteText[0].en).toBe("My new title");
  });
});
