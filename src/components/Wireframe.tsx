// Right column: a rough sketch of the page, top to bottom, so you can see the layout you're describing.
// Boxes are colored by status; click one to jump to its card.

import { layoutRows, type Page, type Project } from "../brief";
import { STATUS_LABEL } from "./bits";

export default function Wireframe({ page, project, onPick }: { page: Page; project: Project; onPick: (id: string) => void }) {
  const rows = layoutRows(page.sections);
  return (
    <aside className="wire">
      <div className="tab-label">Layout sketch</div>
      <div className="wire__page">
        {rows.length === 0 && <p className="muted">Sections appear here as you add them.</p>}
        {rows.map((row) => (
          <div key={row.map((s) => s.id).join()} className={`wire__row ${row.length === 1 ? `wire__row--${row[0].area}` : ""}`}>
            {row.map((s) => {
              const style = project.styles.find((x) => x.id === s.style);
              return (
                <button
                  key={s.id}
                  className={`wire__box wire__box--${s.status}`}
                  onClick={() => onPick(s.id)}
                  title={`${s.name || "Untitled"} · ${STATUS_LABEL[s.status]}${style ? ` · ${style.name}` : ""}`}
                >
                  <span>{s.name || "Untitled"}</span>
                  {style && <small>{style.name}</small>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <ul className="legend">
        <li><span className="dot dot--built" /> Built</li>
        <li><span className="dot dot--requested" /> To build</li>
        <li><span className="dot dot--needs-changes" /> Needs changes</li>
        <li><span className="dot dot--remove" /> Remove</li>
      </ul>
    </aside>
  );
}
