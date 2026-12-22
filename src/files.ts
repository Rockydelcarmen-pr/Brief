// Reading and writing the brief/ folder inside a project. The desktop shell does the actual disk work
// (src-tauri/src/brief_files.rs): crash-safe writes, and only inside a brief/ folder you've picked.
//
// Claude edits these same files (it marks sections "built"). Every write says what it expects on disk:
// the last-modified time we read, or "must not exist yet" for a new page. If the file changed, the
// shell refuses and we report a conflict instead of silently overwriting Claude's changes.

import { invoke } from "@tauri-apps/api/core";
import { basename, join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { parsePage, parseProject, toJson, type Page, type Project } from "./brief";

/** A project folder you picked, e.g. C:\Users\…\Github\Blog. */
export interface Root {
  path: string;
  name: string;
}

/** True inside the desktop app; false in a plain browser (`npm run dev` opened in Edge). */
export const isDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type FileErrorKind = "notAllowed" | "notFound" | "conflict" | "io";
export class FileError extends Error {
  constructor(public kind: FileErrorKind, message: string) {
    super(message);
  }
}

async function call<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (e) {
    const err = e as { kind?: FileErrorKind; message?: string };
    if (err && err.kind) throw new FileError(err.kind, err.message ?? err.kind);
    throw new FileError("io", String(e));
  }
}

// ---------- picking and remembering folders ----------

const RECENT_KEY = "brief-recent-folders";

export function recentFolders(): Root[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((r) => r && typeof r.path === "string") : [];
  } catch {
    return [];
  }
}

export function rememberFolder(root: Root) {
  const list = [root, ...recentFolders().filter((r) => r.path !== root.path)].slice(0, 8);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

export function forgetFolder(path: string) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentFolders().filter((r) => r.path !== path)));
}

/**
 * The folder picker. `recursive: true` is what gives Brief access to the folder's brief/ inside it;
 * the shell remembers that access across restarts (persisted-scope).
 */
export async function pickFolder(defaultPath?: string): Promise<Root | null> {
  const path = await open({ directory: true, recursive: true, defaultPath, title: "Pick the project's folder (e.g. Github\\Blog)" });
  if (typeof path !== "string") return null;
  return { path, name: await basename(path) };
}

// ---------- the brief folder ----------

export interface Loaded {
  project: Project;
  projectStamp: number;
  pages: Record<string, Page>;
  stamps: Record<string, number>; // last-modified per file, for conflict checks
  problems: string[];
}

const briefPath = (root: Root, ...parts: string[]) => join(root.path, "brief", ...parts);

function parseJson(text: string, name: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${name} isn't valid JSON (was it edited by hand?). Fix or restore it from git.`);
  }
}

export async function hasBrief(root: Root): Promise<boolean> {
  try {
    await call("brief_read", { path: await briefPath(root, "project.json") });
    return true;
  } catch (e) {
    if (e instanceof FileError && e.kind === "notFound") return false;
    throw e;
  }
}

export async function loadBrief(root: Root): Promise<Loaded> {
  const p = await call<{ contents: string; mtime: number }>("brief_read", { path: await briefPath(root, "project.json") });
  const project = parseProject(parseJson(p.contents, "project.json"));
  const names = await call<string[]>("brief_list", { dir: await briefPath(root, "pages") });
  const pages: Record<string, Page> = {};
  const stamps: Record<string, number> = {};
  const problems: string[] = [];
  for (const name of names) {
    try {
      const f = await call<{ contents: string; mtime: number }>("brief_read", { path: await briefPath(root, "pages", name) });
      const { page, problems: pr } = parsePage(parseJson(f.contents, name), name);
      // The file name is the source of truth for the slug, so renames by hand don't create duplicates.
      page.slug = name.replace(/\.json$/i, "");
      pages[page.slug] = page;
      stamps[page.slug] = f.mtime;
      problems.push(...pr);
    } catch (e) {
      problems.push(e instanceof Error ? e.message : String(e));
    }
  }
  // Pages on disk but missing from the order go at the end; order entries with no file are dropped.
  const order = project.pageOrder.filter((s) => pages[s]);
  for (const s of Object.keys(pages).sort()) if (!order.includes(s)) order.push(s);
  project.pageOrder = order;
  return { project, projectStamp: p.mtime, pages, stamps, problems };
}

export async function createBrief(root: Root, name: string): Promise<void> {
  const project: Project = { version: 1, name, site: "", textSyncedFrom: "", previewEn: "", previewEs: "", styles: [], pageOrder: [] };
  await call("brief_write", { path: await briefPath(root, "project.json"), contents: toJson(project), expectedMtime: null, mustBeNew: true });
}

export type SaveResult = { ok: true; stamp: number } | { ok: false; conflict: string };

/**
 * Write a page or the project file. `expected` is the stamp we read it at, null for a file that must
 * not exist yet (a new page), or "overwrite" to write regardless.
 */
export async function save(
  root: Root,
  what: { kind: "project"; value: Project } | { kind: "page"; value: Page },
  expected: number | null | "overwrite",
): Promise<SaveResult> {
  const name = what.kind === "project" ? "project.json" : `${what.value.slug}.json`;
  const path = what.kind === "project" ? await briefPath(root, name) : await briefPath(root, "pages", name);
  try {
    const stamp = await call<number>("brief_write", {
      path,
      contents: toJson(what.value),
      expectedMtime: typeof expected === "number" ? expected : null,
      mustBeNew: expected === null,
    });
    return { ok: true, stamp };
  } catch (e) {
    if (e instanceof FileError && e.kind === "conflict") return { ok: false, conflict: name };
    throw e;
  }
}

export async function deletePageFile(root: Root, slug: string): Promise<void> {
  await call("brief_remove", { path: await briefPath(root, "pages", `${slug}.json`) });
}
