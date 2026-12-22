// The catalog of looks the site already has. New sections can be "in the style of" one of these,
// which tells Claude to reuse that component instead of inventing a new look.

import { moveItem, newId, type Project, type SectionStyle } from "../brief";
import { Field } from "./bits";

export default function StylesEditor({ project, onChange }: { project: Project; onChange: (fn: (p: Project) => Project) => void }) {
  const setStyle = (id: string, patch: Partial<SectionStyle>) =>
    onChange((p) => ({ ...p, styles: p.styles.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  return (
    <div className="editor">
      <header className="editor__head">
        <div className="editor__titles">
          <h1>Settings &amp; section styles</h1>
          <p className="muted">
            The looks this site already has. When you add a section "in the style of" one, Claude reuses that piece of code, so new
            sections match the rest of the site.
          </p>
        </div>
      </header>

      <section className="panel">
        <Field
          label="How the site is built"
          hint="one line for whoever builds the brief"
          value={project.site}
          onChange={(v) => onChange((p) => ({ ...p, site: v }))}
        />
        <div className="grid2">
          <Field
            label="Preview address (English)"
            hint="{route} is the page's address"
            multiline={false}
            placeholder="http://localhost:4321{route}"
            value={project.previewEn}
            onChange={(v) => onChange((p) => ({ ...p, previewEn: v }))}
          />
          <Field
            label="Preview address (Spanish)"
            multiline={false}
            placeholder="http://localhost:4321/es{route}"
            value={project.previewEs}
            onChange={(v) => onChange((p) => ({ ...p, previewEs: v }))}
          />
        </div>
      </section>

      {project.styles.map((s, i) => (
        <article key={s.id} className="card is-open">
          <div className="card__body">
            <div className="grid2">
              <Field label="Name" multiline={false} value={s.name} onChange={(v) => setStyle(s.id, { name: v })} />
              <Field label="Where it lives in the code" multiline={false} value={s.source} onChange={(v) => setStyle(s.id, { source: v })} />
            </div>
            <Field label="What it looks like" value={s.looksLike} onChange={(v) => setStyle(s.id, { looksLike: v })} />
            <div className="row">
              <button className="ghost" disabled={i === 0} onClick={() => onChange((p) => ({ ...p, styles: moveItem(p.styles, i, i - 1) }))}>↑</button>
              <button className="ghost" disabled={i === project.styles.length - 1} onClick={() => onChange((p) => ({ ...p, styles: moveItem(p.styles, i, i + 1) }))}>↓</button>
              <button
                className="ghost"
                onClick={() => {
                  if (confirm(`Remove the style "${s.name}"? Sections using it keep their description.`))
                    onChange((p) => ({ ...p, styles: p.styles.filter((x) => x.id !== s.id) }));
                }}
              >
                Remove
              </button>
            </div>
          </div>
        </article>
      ))}

      <button
        className="add"
        onClick={() => onChange((p) => ({ ...p, styles: [...p.styles, { id: newId().replace("s-", "st-"), name: "", looksLike: "", source: "" }] }))}
      >
        + Add a style
      </button>
    </div>
  );
}
