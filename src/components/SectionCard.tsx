// One section of a page, as a card. Folded: a one-line summary. Open: every field.

import { AREAS, editSection, STATUSES, type Section, type Project } from "../brief";
import { AREA_LABEL, Field, STATUS_LABEL, StatusPill } from "./bits";
import SiteText from "./SiteText";

interface Props {
  section: Section;
  index: number;
  count: number;
  project: Project;
  open: boolean;
  onToggle: () => void;
  onChange: (fn: (s: Section) => Section) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}

export default function SectionCard({ section: s, index, count, project, open, onToggle, onChange, onMove, onRemove }: Props) {
  const style = project.styles.find((x) => x.id === s.style) ?? null;
  const set = (patch: Partial<Section>) => onChange((x) => editSection(x, patch));
  const removed = s.status === "remove";

  return (
    <article id={`card-${s.id}`} className={`card card--${s.status} ${open ? "is-open" : ""}`}>
      <header className="card__head">
        <button className="card__toggle" onClick={onToggle} aria-expanded={open}>
          <span className="card__num">{String(index + 1).padStart(2, "0")}</span>
          <span className="card__name">{s.name || "Untitled section"}</span>
          {style && <span className="chip">{style.name}</span>}
          <span className="chip chip--plain">{AREA_LABEL[s.area]}</span>
        </button>
        <StatusPill status={s.status} />
        <span className="card__tools">
          <button className="ghost" title="Move up" disabled={index === 0} onClick={() => onMove(index - 1)}>↑</button>
          <button className="ghost" title="Move down" disabled={index === count - 1} onClick={() => onMove(index + 1)}>↓</button>
          {removed ? (
            <button className="ghost" title="Keep it after all" onClick={() => set({ status: "built" })}>↺</button>
          ) : (
            <button
              className="ghost"
              title={s.status === "requested" ? "Delete" : "Mark for removal from the site"}
              onClick={onRemove}
            >
              ×
            </button>
          )}
        </span>
      </header>

      {!open && s.does && <p className="card__summary" onClick={onToggle}>{s.does}</p>}

      {open && (
        <div className="card__body">
          <div className="grid2">
            <Field label="Section name" multiline={false} value={s.name} onChange={(v) => set({ name: v })} placeholder="e.g. Travel map" />
            <label className="field">
              <span>In the style of</span>
              <select value={s.style ?? ""} onChange={(e) => set({ style: e.target.value || null })}>
                <option value="">Something new</option>
                {project.styles.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </label>
          </div>
          {style && (
            <p className="style-note">
              <strong>{style.name}:</strong> {style.looksLike} <code>{style.source}</code>
            </p>
          )}

          <Field
            label="What it does"
            hint="look, behavior, what happens on hover or click"
            placeholder="e.g. A map of Puerto Rico's 78 towns. It floats up with a soft shadow when the cursor rests on it; clicking a town shows its 2024 result."
            value={s.does}
            onChange={(v) => set({ does: v })}
          />

          {s.siteText.length > 0 && (
            <div className="field">
              <span>Text on the site <em> · edit any line to change it</em></span>
              <SiteText pieces={s.siteText} onChange={(next) => set({ siteText: next })} />
            </div>
          )}
          {(s.siteText.length === 0 || s.content.en || s.content.es) && (
            <>
              <div className="grid2">
                <Field label={s.siteText.length ? "New text (English)" : "Text (English)"} hint={s.translateContent === "en" ? "Claude will translate the Spanish" : "exact words"} value={s.content.en} onChange={(v) => set({ content: { ...s.content, en: v } })} />
                <Field label={s.siteText.length ? "Texto nuevo (español)" : "Texto (español)"} lang="es" hint={s.translateContent === "es" ? "Claude traducirá el inglés" : "palabras exactas"} value={s.content.es} onChange={(v) => set({ content: { ...s.content, es: v } })} />
              </div>
              <div className="translate-row">
                {s.translateContent ? (
                  <span>
                    Claude will translate this text into {s.translateContent === "es" ? "Spanish" : "English"}.{" "}
                    <button className="linkish" onClick={() => set({ translateContent: "" })}>Cancel</button>
                  </span>
                ) : (
                  <>
                    <button className="cell__translate" disabled={!s.content.en.trim()} onClick={() => set({ translateContent: "es" })}>
                      ⇄ Translate English → Spanish
                    </button>
                    <button className="cell__translate" disabled={!s.content.es.trim()} onClick={() => set({ translateContent: "en" })}>
                      ⇄ Translate Spanish → English
                    </button>
                  </>
                )}
              </div>
            </>
          )}
          {s.textLivesIn && (
            <details className="codeplace">
              <summary>Where this lives in the code</summary>
              <code>{s.textLivesIn.split(" + ").join("\n")}</code>
            </details>
          )}

          <div className="grid2">
            <label className="field">
              <span>Where it sits</span>
              <select value={s.area} onChange={(e) => set({ area: e.target.value as Section["area"] })}>
                {AREAS.map((a) => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
              </select>
            </label>
            <Field label="More about placement" multiline={false} placeholder="e.g. next to the intro, sticky while scrolling" value={s.placement} onChange={(v) => set({ placement: v })} />
          </div>

          <Field label="Sources" hint="facts and links this section may use, one per line" value={s.sources} onChange={(v) => set({ sources: v })} />
          <Field label="Notes for Claude" hint="questions, what to change, what to avoid" value={s.notes} onChange={(v) => set({ notes: v })} />

          <label className="field field--inline">
            <span>Status</span>
            <select value={s.status} onChange={(e) => set({ status: e.target.value as Section["status"] })}>
              {STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
            </select>
          </label>
        </div>
      )}
    </article>
  );
}
