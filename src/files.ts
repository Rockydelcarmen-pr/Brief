// Reading and writing the brief/ folder inside a project, with the browser's File System Access API
// (Edge and Chrome). No server: the browser asks once for permission to the folder you pick.
//
// Two things to know:
// - Writes are safe: createWritable() writes to a hidden temporary file and swaps it in on close(),
//   so a crash mid-save never leaves half a file.
// - Claude edits these same files (it marks sections "built"). Before every write we check the file's
//   last-modified time; if it changed since we read it, we refuse and report a conflict instead of
//   silently overwriting Claude's changes.

import { parsePage, parseProject, toJson, type Page, type Project } from "./brief";

declare global {
  interface Window {
    showDirectoryPicker(options?: { mode?: "read" | "readwrite"; id?: string }): Promise<FileSystemDirectoryHandle>;
  }
  interface FileSystemHandle {
    queryPermission(d: { mode: "readwrite" }): Promise<PermissionState>;
    requestPermission(d: { mode: "readwrite" }): Promise<PermissionState>;
  }
}

export const supported = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

// ---------- remembering folders between visits (IndexedDB can store folder handles) ----------

const DB = "brief-editor";
const STORE = "folders";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = run(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const rememberFolder = (h: FileSystemDirectoryHandle) => tx("readwrite", (s) => s.put(h, h.name));
export const forgetFolder = (name: string) => tx("readwrite", (s) => s.delete(name));
export const recentFolders = () => tx<FileSystemDirectoryHandle[]>("readonly", (s) => s.getAll());

/** Must run from a click: browsers only show the permission prompt in response to the user. */
export async function ensurePermission(h: FileSystemDirectoryHandle): Promise<boolean> {
  if ((await h.queryPermission({ mode: "readwrite" })) === "granted") return true;
  return (await h.requestPermission({ mode: "readwrite" })) === "granted";
}

// ---------- the brief folder ----------

export interface Loaded {
  project: Project;
  projectStamp: number;
  pages: Record<string, Page>;
  stamps: Record<string, number>; // last-modified per file, for conflict checks
  problems: string[];
}

async function briefDir(root: FileSystemDirectoryHandle, create = false) {
  return root.getDirectoryHandle("brief", { create });
}

export async function hasBrief(root: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    await (await briefDir(root)).getFileHandle("project.json");
    return true;
  } catch {
    return false;
  }
}

async function readJson(dir: FileSystemDirectoryHandle, name: string) {
  const file = await (await dir.getFileHandle(name)).getFile();
  try {
    return { data: JSON.parse(await file.text()) as unknown, stamp: file.lastModified };
  } catch {
    throw new Error(`${name} isn't valid JSON (was it edited by hand?). Fix or restore it from git.`);
  }
}

export async function loadBrief(root: FileSystemDirectoryHandle): Promise<Loaded> {
  const dir = await briefDir(root);
  const p = await readJson(dir, "project.json");
  const project = parseProject(p.data);
  const pagesDir = await dir.getDirectoryHandle("pages", { create: true });
  const pages: Record<string, Page> = {};
  const stamps: Record<string, number> = {};
  const problems: string[] = [];
  for await (const [name, handle] of pagesDir.entries()) {
    if (handle.kind !== "file" || !name.endsWith(".json")) continue;
    try {
      const { data, stamp } = await readJson(pagesDir, name);
      const { page, problems: pr } = parsePage(data, name);
      // The file name is the source of truth for the slug, so renames by hand don't create duplicates.
      page.slug = name.replace(/\.json$/, "");
      pages[page.slug] = page;
      stamps[page.slug] = stamp;
      problems.push(...pr);
    } catch (e) {
      problems.push(e instanceof Error ? e.message : String(e));
    }
  }
  // Pages on disk but missing from the order go at the end; order entries with no file are dropped.
  const order = project.pageOrder.filter((s) => pages[s]);
  for (const s of Object.keys(pages).sort()) if (!order.includes(s)) order.push(s);
  project.pageOrder = order;
  return { project, projectStamp: p.stamp, pages, stamps, problems };
}

export async function createBrief(root: FileSystemDirectoryHandle, name: string): Promise<void> {
  const dir = await briefDir(root, true);
  await dir.getDirectoryHandle("pages", { create: true });
  const project: Project = { version: 1, name, site: "", textSyncedFrom: "", styles: [], pageOrder: [] };
  await writeFile(dir, "project.json", toJson(project));
}

async function writeFile(dir: FileSystemDirectoryHandle, name: string, text: string): Promise<number> {
  const handle = await dir.getFileHandle(name, { create: true });
  const w = await handle.createWritable();
  await w.write(text);
  await w.close();
  return (await handle.getFile()).lastModified;
}

async function stampOf(dir: FileSystemDirectoryHandle, name: string): Promise<number | null> {
  try {
    return (await (await dir.getFileHandle(name)).getFile()).lastModified;
  } catch {
    return null; // file doesn't exist (yet)
  }
}

export type SaveResult = { ok: true; stamp: number } | { ok: false; conflict: string };

/**
 * Write a page or the project file. `expected` is the stamp we read it at (null for a new file).
 * If the file on disk has a different stamp, someone else changed it: don't write.
 */
export async function save(
  root: FileSystemDirectoryHandle,
  what: { kind: "project"; value: Project } | { kind: "page"; value: Page },
  expected: number | null | "overwrite",
): Promise<SaveResult> {
  const brief = await briefDir(root);
  const dir = what.kind === "project" ? brief : await brief.getDirectoryHandle("pages", { create: true });
  const name = what.kind === "project" ? "project.json" : `${what.value.slug}.json`;
  const onDisk = await stampOf(dir, name);
  if (expected !== "overwrite" && onDisk !== expected) return { ok: false, conflict: name };
  return { ok: true, stamp: await writeFile(dir, name, toJson(what.value)) };
}

export async function deletePageFile(root: FileSystemDirectoryHandle, slug: string): Promise<void> {
  const pages = await (await briefDir(root)).getDirectoryHandle("pages");
  await pages.removeEntry(`${slug}.json`);
}
