// The words on the site now, as rows: a friendly name, the English, the Spanish (decision 0004).
// Rows are grouped by where they live in the code; the code location itself stays out of sight.

import { groupTitle, pieceLabel, type TextPiece } from "../brief";
import { Grow } from "./bits";

interface Props {
  pieces: TextPiece[];
  onChange: (next: TextPiece[]) => void;
}

const BIG_GROUP = 30; // groups longer than this start folded, so long pages stay quick to scroll

export default function SiteText({ pieces, onChange }: Props) {
  // Consecutive pieces from the same place form a group.
  const groups: { from: string; shared: boolean; start: number; rows: TextPiece[] }[] = [];
  pieces.forEach((p, i) => {
    const last = groups[groups.length - 1];
    if (last && last.from === p.from && last.shared === p.shared) last.rows.push(p);
    else groups.push({ from: p.from, shared: p.shared, start: i, rows: [p] });
  });
  const showTitles = groups.length > 1 || groups.some((g) => g.shared || g.from.endsWith("› t()"));

  const set = (index: number, patch: Partial<TextPiece>) =>
    onChange(pieces.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  return (
    <div className="sitetext">
      <div className="sitetext__head">
        <span />
        <span>English</span>
        <span lang="es">Español</span>
      </div>
      {groups.map((g) => {
        const body = g.rows.map((p, j) => {
          const i = g.start + j;
          const label = pieceLabel(p);
          return (
            <div key={i} className={`sitetext__row ${p.shared ? "is-shared" : ""}`}>
              <span className="sitetext__label">{label}</span>
              {p.shared ? (
                <Grow value={p.en} onChange={(v) => set(i, { en: v, es: v })} aria-label={label || "Text"} />
              ) : (
                <>
                  <Grow value={p.en} onChange={(v) => set(i, { en: v })} aria-label={`${label} (English)`} />
                  {p.esKey || p.es || !p.from.includes("› const ") ? (
                    <Grow value={p.es} lang="es" onChange={(v) => set(i, { es: v })} aria-label={`${label} (español)`} />
                  ) : (
                    <span className="sitetext__none" title="This text has no Spanish version in the code">—</span>
                  )}
                </>
              )}
            </div>
          );
        });
        if (!showTitles) return <div key={g.start}>{body}</div>;
        return (
          <details key={g.start} className="sitetext__group" open={g.rows.length <= BIG_GROUP}>
            <summary>
              {groupTitle(g.from, g.shared)} <span className="muted">· {g.rows.length}</span>
            </summary>
            {body}
          </details>
        );
      })}
    </div>
  );
}
