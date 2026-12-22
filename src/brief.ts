// The brief's data model: what a project, a page and a section are, and the rules for changing them.
// Everything here is plain functions with no files or React, so it can be tested on its own (brief.test.ts).
// See docs/decisions/0001-brief-editor.md for why the brief is shaped this way.

export const LANGS = ["en", "es"] as const;
export type Lang = (typeof LANGS)[number];
export type Bilingual = Record<Lang, string>;

// requested: not built yet · built: matches the site · needs-changes: built, but the brief changed since
// remove: built, and should be taken off the site (Claude deletes the card once it's gone from the code)
export const STATUSES = ["requested", "built", "needs-changes", "remove"] as const;
export type Status = (typeof STATUSES)[number];

// Where a section sits on the page. left/right next to each other share a row.
export const AREAS = ["full", "center", "left", "right"] as const;
export type Area = (typeof AREAS)[number];

/** A look that already exists on the site and that new sections can reuse ("in the style of"). */
export interface SectionStyle {
  id: string;
  name: string;
  looksLike: string; // plain-language description of the look
  source: string; // where it lives in the code, e.g. src/components/Folder.astro
}

export interface Section {
  id: string;
  name: string;
  style: string | null; // a SectionStyle id, or null for "something new"
  does: string; // what it does / how it behaves, in Raquel's words
  content: Bilingual; // the exact words. For built sections, a copy of the site's text (kept in step by sync-text)
  textLivesIn: string; // where the words live in the code; "file › EXPORT › key, key" form can be synced
  area: Area;
  placement: string; // anything extra about position ("under the map", "sticky on scroll")
  sources: string; // facts and links this section may use, one per line
  notes: string; // anything else for Claude: questions, what to change
  status: Status;
}

export interface Page {
  version: 1;
  slug: string;
  title: Bilingual;
  route: string; // URL path, e.g. /policy/pc1115 (or #guess for hash routes)
  modeledOn: string | null; // slug of an existing page this one copies the layout of
  does: string; // what the page is for
  notes: string;
  status: Status;
  sections: Section[];
}

export interface Project {
  version: 1;
  name: string;
  site: string; // one line on how the site is built, for whoever implements the brief
  textSyncedFrom: string; // which commit of the site the cards' text was last copied from (scripts/sync-text.mjs)
  styles: SectionStyle[];
  pageOrder: string[]; // page slugs, in the order shown in the editor
}

// ---------- reading files (tolerant) ----------
// Files can be edited by hand or by Claude, so reading never crashes on a missing field:
// it fills the default and reports what it fixed, so the editor can show it.

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T =>
  list.includes(v as T) ? (v as T) : d;

function bilingual(v: unknown): Bilingual {
  if (typeof v === "string") return { en: v, es: "" };
  const o = isObj(v) ? v : {};
  return { en: str(o.en), es: str(o.es) };
}

export function parseSection(raw: unknown, problems: string[], where: string): Section {
  const o = isObj(raw) ? raw : {};
  if (!isObj(raw)) problems.push(`${where}: a section wasn't an object`);
  if (o.status !== undefined && !STATUSES.includes(o.status as Status))
    problems.push(`${where}: unknown status "${String(o.status)}", treated as requested`);
  if (o.area !== undefined && !AREAS.includes(o.area as Area))
    problems.push(`${where}: unknown area "${String(o.area)}", treated as full`);
  return {
    id: str(o.id) || newId(),
    name: str(o.name),
    style: typeof o.style === "string" && o.style ? o.style : null,
    does: str(o.does),
    content: bilingual(o.content),
    textLivesIn: str(o.textLivesIn),
    area: oneOf(AREAS, o.area, "full"),
    placement: str(o.placement),
    sources: str(o.sources),
    notes: str(o.notes),
    status: oneOf(STATUSES, o.status, "requested"),
  };
}

export function parsePage(raw: unknown, fileName: string): { page: Page; problems: string[] } {
  if (!isObj(raw)) throw new Error(`${fileName} isn't a JSON object`);
  const problems: string[] = [];
  const slug = str(raw.slug) || fileName.replace(/\.json$/, "");
  const sections = Array.isArray(raw.sections) ? raw.sections : [];
  const page: Page = {
    version: 1,
    slug,
    title: bilingual(raw.title),
    route: str(raw.route),
    modeledOn: typeof raw.modeledOn === "string" && raw.modeledOn ? raw.modeledOn : null,
    does: str(raw.does),
    notes: str(raw.notes),
    status: oneOf(STATUSES, raw.status, "requested"),
    sections: sections.map((s, i) => parseSection(s, problems, `${fileName} section ${i + 1}`)),
  };
  const ids = new Set<string>();
  for (const s of page.sections) {
    if (ids.has(s.id)) {
      problems.push(`${fileName}: two sections had the id "${s.id}", gave the second a new one`);
      s.id = newId();
    }
    ids.add(s.id);
  }
  return { page, problems };
}

export function parseProject(raw: unknown): Project {
  if (!isObj(raw)) throw new Error("project.json isn't a JSON object");
  const styles = Array.isArray(raw.styles) ? raw.styles : [];
  return {
    version: 1,
    name: str(raw.name, "Untitled project"),
    site: str(raw.site),
    textSyncedFrom: str(raw.textSyncedFrom),
    styles: styles.filter(isObj).map((s) => ({
      id: str(s.id) || newId(),
      name: str(s.name),
      looksLike: str(s.looksLike),
      source: str(s.source),
    })),
    pageOrder: Array.isArray(raw.pageOrder) ? raw.pageOrder.filter((x): x is string => typeof x === "string") : [],
  };
}

/** Pretty JSON with a fixed key order (parse first), so git diffs only show real changes. */
export function toJson(value: Page | Project): string {
  const clean = "sections" in value ? parsePage(value, value.slug + ".json").page : parseProject(value);
  return JSON.stringify(clean, null, 2) + "\n";
}

// ---------- making things ----------

export function newId(): string {
  return "s-" + Math.random().toString(36).slice(2, 8);
}

export function slugify(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // é → e
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "page"
  );
}

export function newSection(style: SectionStyle | null): Section {
  return {
    id: newId(),
    name: style ? style.name : "",
    style: style ? style.id : null,
    does: "",
    content: { en: "", es: "" },
    textLivesIn: "",
    area: "full",
    placement: "",
    sources: "",
    notes: "",
    status: "requested",
  };
}

export function newPage(title: string, taken: string[], modeledOn: Page | null): Page {
  let slug = slugify(title);
  for (let n = 2; taken.includes(slug); n++) slug = `${slugify(title)}-${n}`;
  return {
    version: 1,
    slug,
    title: { en: title, es: "" },
    route: "",
    modeledOn: modeledOn ? modeledOn.slug : null,
    does: "",
    notes: "",
    status: "requested",
    // "In the style of" a page: same sections, same looks, same placement, but empty words.
    sections: modeledOn
      ? modeledOn.sections
          .filter((s) => s.status !== "remove")
          .map((s) => ({ ...s, id: newId(), content: { en: "", es: "" }, textLivesIn: "", sources: "", notes: "", status: "requested" as const }))
      : [],
  };
}

// ---------- the status rules ----------

/** Fields that change what gets built. Editing one on a built section means the site no longer matches. */
const BUILD_FIELDS = ["name", "style", "does", "content", "area", "placement", "sources"] as const;

export function editSection(s: Section, patch: Partial<Section>): Section {
  const next = { ...s, ...patch };
  if ("status" in patch) return next; // a status picked by hand wins
  const changed = BUILD_FIELDS.some((k) => JSON.stringify(s[k]) !== JSON.stringify(next[k]));
  if (changed && s.status === "built") next.status = "needs-changes";
  return next;
}

const PAGE_BUILD_FIELDS = ["title", "route", "does"] as const;

export function editPage(p: Page, patch: Partial<Omit<Page, "sections">>): Page {
  const next = { ...p, ...patch };
  if ("status" in patch) return next;
  const changed = PAGE_BUILD_FIELDS.some((k) => JSON.stringify(p[k]) !== JSON.stringify(next[k]));
  if (changed && p.status === "built") next.status = "needs-changes";
  return next;
}

/** Never-built sections just go; built ones are marked "remove" so Claude knows to take them off the site. */
export function removeSection(p: Page, id: string): Page {
  const s = p.sections.find((x) => x.id === id);
  if (!s) return p;
  if (s.status === "requested") return { ...p, sections: p.sections.filter((x) => x.id !== id) };
  return { ...p, sections: p.sections.map((x) => (x.id === id ? { ...x, status: "remove" as const } : x)) };
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Group sections into wireframe rows: a left next to a right (either order) share a row. */
export function layoutRows(sections: Section[]): Section[][] {
  const rows: Section[][] = [];
  for (let i = 0; i < sections.length; i++) {
    const a = sections[i];
    const b = sections[i + 1];
    const pair = b && ((a.area === "left" && b.area === "right") || (a.area === "right" && b.area === "left"));
    if (pair) {
      rows.push(a.area === "left" ? [a, b] : [b, a]);
      i++;
    } else rows.push([a]);
  }
  return rows;
}

/** One line for the sidebar: how much is waiting to be built on a page. */
export function pendingCount(p: Page): number {
  const own = p.status === "built" ? 0 : 1;
  return own + p.sections.filter((s) => s.status !== "built").length;
}
