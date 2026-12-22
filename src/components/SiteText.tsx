// The words on the site now, as rows: a friendly name, the English, the Spanish (decision 0004).
// Rows are grouped by where they live in the code; the code location itself stays out of sight.

import { groupTitle, pieceLabel, type Lang, type TextPiece } from "../brief";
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
        <span>
          English <BulkTranslate pieces={pieces} to="en" onChange={onChange} />
        </span>
        <span lang="es">
          Español <BulkTranslate pieces={pieces} to="es" onChange={onChange} />
        </span>
      </div>
      {groups.map((g) => {
        const body = g.rows.map((p, j) => {
          const i = g.start + j;
          const label = pieceLabel(p);
          const hasSpanish = p.esKey || p.es || !p.from.includes("› const ");
          return (
            <div key={i} className={`sitetext__row ${p.shared ? "is-shared" : ""}`}>
              <span className="sitetext__label">{label}</span>
              {p.shared ? (
                <Grow value={p.en} onChange={(v) => set(i, { en: v, es: v })} aria-label={label || "Text"} />
              ) : (
                <>
                  <Cell piece={p} lang="en" label={label} canTranslate={!!hasSpanish} onChange={(patch) => set(i, patch)} />
                  {hasSpanish ? (
                    <Cell piece={p} lang="es" label={label} canTranslate onChange={(patch) => set(i, patch)} />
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

const LANG_NAME = { en: "English", es: "Spanish" } as const;
const other = (l: Lang): Lang => (l === "en" ? "es" : "en");

/** One language of one row: the text box, and "Translate" to ask Claude to fill it from the other language. */
function Cell({ piece, lang, label, canTranslate, onChange }: {
  piece: TextPiece;
  lang: Lang;
  label: string;
  canTranslate: boolean;
  onChange: (patch: Partial<TextPiece>) => void;
}) {
  const waiting = piece.translate === lang;
  return (
    <div className={`cell ${waiting ? "is-waiting" : ""}`}>
      <Grow
        value={piece[lang]}
        lang={lang}
        onChange={(v) => onChange({ [lang]: v })}
        aria-label={`${label} (${lang === "en" ? "English" : "español"})`}
        readOnly={waiting}
      />
      {waiting ? (
        <span className="cell__note">
          Claude will translate this from {LANG_NAME[other(lang)]}.{" "}
          <button className="linkish" onClick={() => onChange({ translate: "" })}>Cancel</button>
        </span>
      ) : (
        canTranslate && (
          <button
            className="cell__translate"
            title={`Ask Claude to translate the ${LANG_NAME[other(lang)]} into ${LANG_NAME[lang]}`}
            onClick={() => onChange({ translate: lang })}
          >
            ⇄ Translate from {other(lang).toUpperCase()}
          </button>
        )
      )}
    </div>
  );
}

/** In the header: mark (or unmark) every row of this card for translation into one language. */
function BulkTranslate({ pieces, to, onChange }: { pieces: TextPiece[]; to: Lang; onChange: (next: TextPiece[]) => void }) {
  const eligible = pieces.filter((p) => !p.shared && (to === "en" || p.esKey || p.es || !p.from.includes("› const ")));
  if (eligible.length < 2) return null;
  const all = eligible.every((p) => p.translate === to);
  return (
    <button
      className="linkish bulk"
      title={all ? "Cancel all these translation requests" : `Ask Claude to translate every row into ${LANG_NAME[to]}`}
      onClick={() =>
        onChange(pieces.map((p) => (eligible.includes(p) ? { ...p, translate: all ? "" : to } : p)))
      }
    >
      {all ? "cancel all" : "translate all"}
    </button>
  );
}
