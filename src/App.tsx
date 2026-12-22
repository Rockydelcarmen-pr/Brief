// The app shell: which folder is open, what's loaded from it, and autosave.
// All edits go through `update…` functions here, which mark the file dirty; one timer saves dirty files.

import { useCallback, useEffect, useRef, useState } from "react";
import type { Page, Project } from "./brief";
import { deletePageFile, loadBrief, save, type Loaded, type Root } from "./files";
import Home from "./components/Home";
import Sidebar from "./components/Sidebar";
import PageEditor from "./components/PageEditor";
import StylesEditor from "./components/StylesEditor";
import Wireframe from "./components/Wireframe";
import Preview from "./components/Preview";

type Key = "project" | `page:${string}`;
type SaveState = "saved" | "saving" | "unsaved" | "conflict" | "error";
const SAVE_DELAY = 700;

export default function App() {
  const [root, setRoot] = useState<Root | null>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [selected, setSelected] = useState<string | "styles" | null>(null);
  const [dirty, setDirty] = useState<Set<Key>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [conflict, setConflict] = useState<{ key: Key; file: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focusSection, setFocusSection] = useState<string | null>(null);
  const [side, setSide] = useState<"sketch" | "preview">("sketch");

  // Refs so the save timer always sees the latest values without restarting on every keystroke.
  const dataRef = useRef(data);
  dataRef.current = data;

  const open = useCallback(async (folder: Root) => {
    try {
      const loaded = await loadBrief(folder);
      setRoot(folder);
      setData(loaded);
      setDirty(new Set());
      setConflict(null);
      setSaveState("saved");
      setSelected((cur) => (cur && (cur === "styles" || loaded.pages[cur]) ? cur : loaded.project.pageOrder[0] ?? "styles"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // ---------- edits ----------

  const markDirty = (key: Key) => setDirty((d) => new Set(d).add(key));

  const updateProject = (fn: (p: Project) => Project) => {
    setData((d) => (d ? { ...d, project: fn(d.project) } : d));
    markDirty("project");
  };

  const updatePage = (slug: string, fn: (p: Page) => Page) => {
    setData((d) => (d ? { ...d, pages: { ...d.pages, [slug]: fn(d.pages[slug]) } } : d));
    markDirty(`page:${slug}`);
  };

  const addPage = (page: Page) => {
    setData((d) =>
      d ? { ...d, pages: { ...d.pages, [page.slug]: page }, project: { ...d.project, pageOrder: [...d.project.pageOrder, page.slug] } } : d,
    );
    markDirty(`page:${page.slug}`);
    markDirty("project");
    setSelected(page.slug);
  };

  const deletePage = async (slug: string) => {
    const page = data?.pages[slug];
    if (!page || !root) return;
    if (page.status !== "requested") {
      // It exists on the site: mark it so Claude takes it down, instead of losing the record.
      updatePage(slug, (p) => ({ ...p, status: "remove" }));
      return;
    }
    if (!confirm(`Delete the page "${page.title.en || slug}" from the brief?`)) return;
    try {
      if (data.stamps[slug] !== undefined) await deletePageFile(root, slug);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    setData((d) => {
      if (!d) return d;
      const pages = { ...d.pages };
      delete pages[slug];
      const stamps = { ...d.stamps };
      delete stamps[slug];
      return { ...d, pages, stamps, project: { ...d.project, pageOrder: d.project.pageOrder.filter((s) => s !== slug) } };
    });
    setDirty((d) => {
      const n = new Set(d);
      n.delete(`page:${slug}`);
      n.add("project");
      return n;
    });
    setSelected((cur) => (cur === slug ? null : cur));
  };

  // ---------- autosave ----------

  const flush = useCallback(
    async (keys: Key[], overwrite = false) => {
      const d = dataRef.current;
      if (!d || !root) return;
      setSaveState("saving");
      for (const key of keys) {
        const isProject = key === "project";
        const slug = isProject ? "" : key.slice(5);
        if (!isProject && !d.pages[slug]) continue; // deleted meanwhile
        const value = isProject ? d.project : d.pages[slug];
        try {
          const res = await save(
            root,
            isProject ? { kind: "project", value: d.project } : { kind: "page", value: d.pages[slug] },
            overwrite ? "overwrite" : isProject ? d.projectStamp : d.stamps[slug] ?? null,
          );
          if (!res.ok) {
            setConflict({ key, file: res.conflict });
            setSaveState("conflict");
            return;
          }
          setData((cur) =>
            cur ? (isProject ? { ...cur, projectStamp: res.stamp } : { ...cur, stamps: { ...cur.stamps, [slug]: res.stamp } }) : cur,
          );
          // If you kept typing while this was being written, the file is still behind: leave it dirty.
          const now = dataRef.current;
          const unchanged = now && (isProject ? now.project === value : now.pages[slug] === value);
          if (unchanged)
            setDirty((cur) => {
              const n = new Set(cur);
              n.delete(key);
              return n;
            });
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
          setSaveState("error");
          return;
        }
      }
      setSaveState("saved");
    },
    [root],
  );

  useEffect(() => {
    if (dirty.size === 0 || conflict) return;
    setSaveState("unsaved");
    const t = setTimeout(() => flush([...dirty]), SAVE_DELAY);
    return () => clearTimeout(t);
  }, [dirty, data, conflict, flush]);

  // Coming back to the window (e.g. after Claude built something): pick up changes from disk,
  // but only when nothing is waiting to be saved, so your own edits are never thrown away.
  useEffect(() => {
    const onFocus = () => {
      if (root && dirty.size === 0 && !conflict) open(root);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [root, dirty, conflict, open]);

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty.size > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  // ---------- screens ----------

  if (!root || !data) return <Home onOpen={open} error={error} />;

  const page = selected && selected !== "styles" ? data.pages[selected] : null;

  return (
    <div className={`shell ${page && side === "preview" ? "shell--preview" : ""}`}>
      <Sidebar
        project={data.project}
        pages={data.pages}
        selected={selected}
        saveState={saveState}
        onSelect={setSelected}
        onAddPage={addPage}
        onDeletePage={deletePage}
        onReorder={(order) => updateProject((p) => ({ ...p, pageOrder: order }))}
        onRenameProject={(name) => updateProject((p) => ({ ...p, name }))}
        onClose={() => {
          if (dirty.size > 0 && !confirm("Some edits aren't saved yet. Close anyway?")) return;
          setRoot(null);
          setData(null);
        }}
      />

      <main className="main">
        {error && (
          <div className="banner banner--error">
            {error} <button onClick={() => setError(null)}>Dismiss</button>
          </div>
        )}
        {conflict && (
          <div className="banner banner--conflict">
            <strong>{conflict.file} changed on disk</strong> while you were editing it (probably Claude marking sections
            built). Your latest edits to it aren't saved.
            <div className="banner__actions">
              <button onClick={() => open(root)}>Load the version on disk (drop my unsaved edits)</button>
              <button
                onClick={() => {
                  setConflict(null);
                  flush([conflict.key], true);
                }}
              >
                Keep mine (overwrite the file)
              </button>
            </div>
          </div>
        )}
        {data.problems.length > 0 && (
          <details className="banner banner--note">
            <summary>Fixed {data.problems.length} small problem(s) while reading the files</summary>
            <ul>{data.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </details>
        )}

        {selected === "styles" && (
          <StylesEditor project={data.project} onChange={(fn) => updateProject(fn)} />
        )}
        {page && (
          <PageEditor
            key={page.slug}
            page={page}
            project={data.project}
            pages={data.pages}
            focusSection={focusSection}
            onFocused={() => setFocusSection(null)}
            onChange={(fn) => updatePage(page.slug, fn)}
          />
        )}
        {!page && selected !== "styles" && (
          <div className="empty">
            <p>Pick a page on the left, or add one.</p>
          </div>
        )}
      </main>

      {page && (
        <aside className="wire">
          <div className="seg seg--tabs" role="tablist">
            <button role="tab" aria-selected={side === "sketch"} onClick={() => setSide("sketch")}>Sketch</button>
            <button role="tab" aria-selected={side === "preview"} onClick={() => setSide("preview")}>Preview</button>
          </div>
          {side === "sketch" ? (
            <Wireframe page={page} project={data.project} onPick={setFocusSection} />
          ) : (
            <Preview root={root} project={data.project} page={page} />
          )}
        </aside>
      )}
    </div>
  );
}
