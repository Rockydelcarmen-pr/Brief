// The middle column: one page's details, then its sections as cards.

import { useEffect, useState } from "react";
import { editPage, moveItem, newSection, removeSection, STATUSES, translationsWaiting, type Page, type Project } from "../brief";
import { Field, STATUS_LABEL, StatusPill } from "./bits";
import SectionCard from "./SectionCard";

interface Props {
  page: Page;
  project: Project;
  pages: Record<string, Page>;
  focusSection: string | null;
  onFocused: () => void;
  onChange: (fn: (p: Page) => Page) => void;
}

export default function PageEditor({ page, project, pages, focusSection, onFocused, onChange }: Props) {
  // Built sections start folded (there are many); new ones start open.
  const [open, setOpen] = useState<Set<string>>(() => new Set(page.sections.filter((s) => s.status !== "built").map((s) => s.id)));
  const [picking, setPicking] = useState(false);
  const [showDetails, setShowDetails] = useState(page.status !== "built");

  // Clicking a box in the wireframe opens and scrolls to its card.
  useEffect(() => {
    if (!focusSection) return;
    setOpen((o) => new Set(o).add(focusSection));
    requestAnimationFrame(() => document.getElementById(`card-${focusSection}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    onFocused();
  }, [focusSection, onFocused]);

  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const setPage = (patch: Partial<Omit<Page, "sections">>) => onChange((p) => editPage(p, patch));
  const model = page.modeledOn ? pages[page.modeledOn] : null;

  return (
    <div className="editor">
      <header className="editor__head">
        <div className="editor__titles">
          <h1>{page.title.en || page.title.es || page.slug}</h1>
          <div className="meta">
            <StatusPill status={page.status} />
            {translationsWaiting(page) > 0 && <span className="pill pill--translate">{translationsWaiting(page)} to translate</span>}
            {page.route && <code>{page.route}</code>}
            {model && <span>In the style of <em>{model.title.en}</em></span>}
            <span className="muted">brief/pages/{page.slug}.json</span>
          </div>
        </div>
        <button className="ghost" onClick={() => setShowDetails((v) => !v)}>{showDetails ? "Hide page details" : "Page details"}</button>
      </header>

      {showDetails && (
        <section className="panel">
          <div className="grid2">
            <Field label="Title (English)" multiline={false} value={page.title.en} onChange={(v) => setPage({ title: { ...page.title, en: v } })} />
            <Field label="Título (español)" lang="es" multiline={false} value={page.title.es} onChange={(v) => setPage({ title: { ...page.title, es: v } })} />
          </div>
          <div className="grid2">
            <Field label="Address" hint="URL path" multiline={false} placeholder="/policy/my-campaign" value={page.route} onChange={(v) => setPage({ route: v })} />
            <label className="field">
              <span>Status</span>
              <select value={page.status} onChange={(e) => setPage({ status: e.target.value as Page["status"] })}>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </label>
          </div>
          <Field label="What this page is for" placeholder="Who it's for and what they should come away with." value={page.does} onChange={(v) => setPage({ does: v })} />
          <Field label="Notes for Claude" value={page.notes} onChange={(v) => setPage({ notes: v })} />
        </section>
      )}

      <div className="tab-label">Sections, top to bottom</div>
      {page.sections.length === 0 && <p className="muted">No sections yet. Add the first one below.</p>}
      {page.sections.map((s, i) => (
        <SectionCard
          key={s.id}
          section={s}
          index={i}
          count={page.sections.length}
          project={project}
          open={open.has(s.id)}
          onToggle={() => toggle(s.id)}
          onChange={(fn) => onChange((p) => ({ ...p, sections: p.sections.map((x) => (x.id === s.id ? fn(x) : x)) }))}
          onMove={(to) => onChange((p) => ({ ...p, sections: moveItem(p.sections, i, to) }))}
          onRemove={() => onChange((p) => removeSection(p, s.id))}
        />
      ))}

      {picking ? (
        <div className="picker">
          <div className="picker__head">
            <strong>Add a section in the style of…</strong>
            <button className="ghost" onClick={() => setPicking(false)}>Cancel</button>
          </div>
          <div className="picker__grid">
            <button
              className="picker__item picker__item--blank"
              onClick={() => {
                const s = newSection(null);
                onChange((p) => ({ ...p, sections: [...p.sections, s] }));
                setOpen((o) => new Set(o).add(s.id));
                setPicking(false);
              }}
            >
              <strong>Something new</strong>
              <span>Describe it from scratch: a map, an animation, a tool…</span>
            </button>
            {project.styles.map((st) => (
              <button
                key={st.id}
                className="picker__item"
                onClick={() => {
                  const s = newSection(st);
                  onChange((p) => ({ ...p, sections: [...p.sections, s] }));
                  setOpen((o) => new Set(o).add(s.id));
                  setPicking(false);
                }}
              >
                <strong>{st.name}</strong>
                <span>{st.looksLike}</span>
              </button>
            ))}
          </div>
          {project.styles.length === 0 && <p className="muted">No section styles yet. Add the site's existing looks under "Section styles".</p>}
        </div>
      ) : (
        <button className="add" onClick={() => setPicking(true)}>+ Add section</button>
      )}
    </div>
  );
}
