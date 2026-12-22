import { describe, expect, it } from "vitest";
import { editPage, editSection, groupTitle, layoutRows, newPage, newSection, parsePage, pieceLabel, previewUrl, translationsWaiting, removeSection, slugify, toJson, type Page, type Section } from "./brief";

const sec = (over: Partial<Section> = {}): Section => ({ ...newSection(null), ...over });
const page = (sections: Section[], over: Partial<Page> = {}): Page => ({ ...newPage("Home", [], null), sections, ...over });

describe("status rules", () => {
  it("editing what a built section does marks it needs-changes", () => {
    expect(editSection(sec({ status: "built" }), { does: "floats up on hover" }).status).toBe("needs-changes");
  });
  it("editing its notes does not (notes don't change what's built)", () => {
    expect(editSection(sec({ status: "built" }), { notes: "question" }).status).toBe("built");
  });
  it("a requested section stays requested", () => {
    expect(editSection(sec(), { does: "x" }).status).toBe("requested");
  });
  it("a status chosen by hand wins", () => {
    expect(editSection(sec({ status: "needs-changes" }), { does: "y", status: "built" }).status).toBe("built");
  });
  it("changing a built page's title marks it needs-changes", () => {
    expect(editPage(page([], { status: "built" }), { title: { en: "New", es: "" } }).status).toBe("needs-changes");
  });
});

describe("removing", () => {
  it("a never-built section is deleted outright", () => {
    const s = sec();
    expect(removeSection(page([s]), s.id).sections).toHaveLength(0);
  });
  it("a built section is kept and marked remove, so Claude takes it off the site", () => {
    const s = sec({ status: "built" });
    expect(removeSection(page([s]), s.id).sections[0].status).toBe("remove");
  });
});

describe("pages in the style of another", () => {
  it("copies the sections' looks and layout with empty words and new ids", () => {
    const model = page([sec({ name: "Hero", style: "st-folder", area: "left", status: "built", content: { en: "hi", es: "hola" }, textLivesIn: "x.ts" })], { slug: "home" });
    const p = newPage("Electoral map", ["home"], model);
    expect(p.slug).toBe("electoral-map");
    expect(p.modeledOn).toBe("home");
    expect(p.sections[0]).toMatchObject({ name: "Hero", style: "st-folder", area: "left", status: "requested", content: { en: "", es: "" }, textLivesIn: "" });
    expect(p.sections[0].id).not.toBe(model.sections[0].id);
  });
  it("gives a unique slug", () => {
    expect(newPage("Home", ["home", "home-2"], null).slug).toBe("home-3");
  });
});

describe("reading files", () => {
  it("fills missing fields and reports unknown values instead of crashing", () => {
    const { page: p, problems } = parsePage({ title: "Hi", sections: [{ id: "a", status: "done", area: "top" }] }, "hi.json");
    expect(p.slug).toBe("hi");
    expect(p.title).toEqual({ en: "Hi", es: "" });
    expect(p.sections[0]).toMatchObject({ status: "requested", area: "full", content: { en: "", es: "" } });
    expect(problems).toHaveLength(2);
  });
  it("fixes duplicate section ids", () => {
    const { page: p, problems } = parsePage({ sections: [{ id: "a" }, { id: "a" }] }, "x.json");
    expect(p.sections[0].id).not.toBe(p.sections[1].id);
    expect(problems).toHaveLength(1);
  });
  it("writes keys in a fixed order so git diffs stay small", () => {
    const p = { ...page([sec()]), does: "d" };
    const reversed = Object.fromEntries(Object.entries(p).reverse()) as unknown as Page;
    expect(Object.keys(reversed)[0]).not.toBe(Object.keys(p)[0]);
    expect(toJson(reversed)).toBe(toJson(p));
  });
  it("rejects a file that isn't an object", () => {
    expect(() => parsePage([], "x.json")).toThrow();
  });
});

describe("layout sketch", () => {
  it("puts a left next to a right in one row, others alone", () => {
    const rows = layoutRows([sec({ area: "full" }), sec({ area: "right" }), sec({ area: "left" }), sec({ area: "left" })]);
    expect(rows.map((r) => r.map((s) => s.area))).toEqual([["full"], ["left", "right"], ["left"]]);
  });
});

describe("friendly names for text rows", () => {
  const p = (from: string, key: string) => ({ from, key, esKey: "", shared: false, en: "", es: "", translate: "" as const });
  it("splits code names into words and counts from 1", () => {
    expect(pieceLabel(p("a.ts › landing", "heroLine1"))).toBe("Hero line 1");
    expect(pieceLabel(p("a.ts › landing", "orgs.0.name"))).toBe("Organizations 1 · name");
    expect(pieceLabel(p("a.ts › pc", "fullNamePh"))).toBe("Full name placeholder");
  });
  it("drops the constant's own name and leaves inline labels unnamed", () => {
    expect(pieceLabel(p("G.jsx › const LAWS | WHAT_ES", "LAWS.2.what"))).toBe("#3 · what");
    expect(pieceLabel(p("App.jsx › t()", "4"))).toBe("");
  });
  it("titles groups in plain words", () => {
    expect(groupTitle("App.jsx › t()", false)).toBe("Buttons and small labels");
    expect(groupTitle("landing.ts › extLinks", true)).toBe("Ext links (same in both languages)");
  });
});

it("editing a built section's site text marks it needs-changes", () => {
  const s = sec({ status: "built", siteText: [{ from: "a › b", key: "k", esKey: "", shared: false, en: "Hi", es: "Hola", translate: "" as const }] });
  expect(editSection(s, { siteText: [{ ...s.siteText[0], en: "Hello" }] }).status).toBe("needs-changes");
});

describe("preview address", () => {
  it("puts the page's route into the site's address", () => {
    expect(previewUrl("http://localhost:4321{route}", "/policy/pc1115")).toBe("http://localhost:4321/policy/pc1115");
    expect(previewUrl("http://localhost:4321/es{route}", "/")).toBe("http://localhost:4321/es/");
    expect(previewUrl("http://localhost:5173/?lang=es{route}", "#guess")).toBe("http://localhost:5173/?lang=es#guess");
    expect(previewUrl("http://localhost:5173/?lang=en{route}", "#")).toBe("http://localhost:5173/?lang=en");
  });
  it("is empty when the project has no preview address", () => {
    expect(previewUrl("", "/x")).toBe("");
  });
});

describe("translation requests", () => {
  const row = { from: "a › b", key: "k", esKey: "", shared: false, en: "Hi", es: "Hola", translate: "" as const };
  it("asking for a translation on a built section marks it needs-changes", () => {
    const s = sec({ status: "built", siteText: [row] });
    expect(editSection(s, { siteText: [{ ...row, translate: "es" }] }).status).toBe("needs-changes");
    expect(editSection(sec({ status: "built" }), { translateContent: "en" }).status).toBe("needs-changes");
  });
  it("reads requests from files, ignoring nonsense and shared values", () => {
    const { page: p } = parsePage(
      { sections: [{ translateContent: "fr", siteText: [{ ...row, translate: "es" }, { ...row, translate: "x" }, { ...row, shared: true, translate: "es" }] }] },
      "x.json",
    );
    expect(p.sections[0].translateContent).toBe("");
    expect(p.sections[0].siteText.map((r) => r.translate)).toEqual(["es", "", ""]);
  });
  it("counts what a page is waiting on", () => {
    const p = page([sec({ translateContent: "es", siteText: [{ ...row, translate: "en" }, row] })]);
    expect(translationsWaiting(p)).toBe(2);
  });
});

it("slugify drops accents", () => {
  expect(slugify("¿Quién decide?")).toBe("quien-decide");
});
