// Left column: project name, the page list (reorder, add, remove) and the section-styles catalog.

import { useState } from "react";
import { moveItem, newPage, pendingCount, type Page, type Project } from "../brief";
import { StatusDot } from "./bits";
import ThemePicker from "./ThemePicker";

interface Props {
  project: Project;
  pages: Record<string, Page>;
  selected: string | null;
  saveState: string;
  onSelect: (slug: string) => void;
  onAddPage: (p: Page) => void;
  onDeletePage: (slug: string) => void;
  onReorder: (order: string[]) => void;
  onRenameProject: (name: string) => void;
  onClose: () => void;
}

const SAVE_LABEL: Record<string, string> = {
  saved: "Saved",
  saving: "Saving…",
  unsaved: "Editing…",
  conflict: "Not saved: file changed on disk",
  error: "Not saved: error",
};

export default function Sidebar(p: Props) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [modeledOn, setModeledOn] = useState("");
  const order = p.project.pageOrder;

  return (
    <aside className="side">
      <div className="side__top">
        <input
          className="side__name"
          value={p.project.name}
          onChange={(e) => p.onRenameProject(e.target.value)}
          aria-label="Project name"
        />
        <span className={`save save--${p.saveState}`}>{SAVE_LABEL[p.saveState]}</span>
      </div>

      <div className="tab-label">Pages</div>
      <ol className="pages">
        {order.map((slug, i) => {
          const pg = p.pages[slug];
          if (!pg) return null;
          const waiting = pendingCount(pg);
          return (
            <li key={slug} className={`pages__item ${p.selected === slug ? "is-on" : ""} ${pg.status === "remove" ? "is-removed" : ""}`}>
              <button className="pages__open" onClick={() => p.onSelect(slug)}>
                <StatusDot status={pg.status} />
                <span className="pages__title">{pg.title.en || pg.title.es || slug}</span>
                {waiting > 0 && <span className="badge" title="Things waiting to be built">{waiting}</span>}
              </button>
              <span className="pages__tools">
                <button className="ghost" title="Move up" onClick={() => p.onReorder(moveItem(order, i, i - 1))} disabled={i === 0}>↑</button>
                <button className="ghost" title="Move down" onClick={() => p.onReorder(moveItem(order, i, i + 1))} disabled={i === order.length - 1}>↓</button>
                <button
                  className="ghost"
                  title={pg.status === "requested" ? "Delete page" : "Mark for removal from the site"}
                  onClick={() => p.onDeletePage(slug)}
                >
                  ×
                </button>
              </span>
            </li>
          );
        })}
      </ol>

      {adding ? (
        <form
          className="side__add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            p.onAddPage(newPage(title.trim(), order, modeledOn ? p.pages[modeledOn] : null));
            setAdding(false);
            setTitle("");
            setModeledOn("");
          }}
        >
          <label className="field">
            <span>Page title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="e.g. Electoral map" />
          </label>
          <label className="field">
            <span>In the style of</span>
            <select value={modeledOn} onChange={(e) => setModeledOn(e.target.value)}>
              <option value="">A blank page</option>
              {order.map((s) => p.pages[s] && (
                <option key={s} value={s}>{p.pages[s].title.en || s} (copy its sections)</option>
              ))}
            </select>
          </label>
          <div className="row">
            <button type="submit" className="primary">Add page</button>
            <button type="button" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <button className="side__new" onClick={() => setAdding(true)}>+ New page</button>
      )}

      <div className="tab-label">Project</div>
      <button className={`side__link ${p.selected === "styles" ? "is-on" : ""}`} onClick={() => p.onSelect("styles")}>
        Settings &amp; styles ({p.project.styles.length})
      </button>
      <button className="side__link" onClick={p.onClose}>Switch project</button>
      <ThemePicker />
    </aside>
  );
}
