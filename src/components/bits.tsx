// Small shared pieces: status labels and dots, and a text box that grows as you type.

import { useLayoutEffect, useRef } from "react";
import type { Area, Status } from "../brief";

export const STATUS_LABEL: Record<Status, string> = {
  requested: "To build",
  built: "Built",
  "needs-changes": "Needs changes",
  remove: "Remove from site",
};

export const AREA_LABEL: Record<Area, string> = {
  full: "Full width",
  center: "Centered column",
  left: "Left side",
  right: "Right side",
};

export function StatusDot({ status }: { status: Status }) {
  return <span className={`dot dot--${status}`} title={STATUS_LABEL[status]} />;
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={`pill pill--${status}`}>{STATUS_LABEL[status]}</span>;
}

/** A bare text box that grows with its text (used in the site-text rows). */
export function Grow({ value, onChange, lang, ...rest }: { value: string; onChange: (v: string) => void; lang?: string; readOnly?: boolean; "aria-label"?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  }, [value]);
  return <textarea ref={ref} rows={1} value={value} lang={lang} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

interface FieldProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  lang?: string;
}

export function Field({ label, hint, value, onChange, placeholder, multiline = true, lang }: FieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  }, [value]);
  return (
    <label className="field">
      <span>
        {label}
        {hint && <em> · {hint}</em>}
      </span>
      {multiline ? (
        <textarea ref={ref} rows={2} value={value} placeholder={placeholder} lang={lang} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={value} placeholder={placeholder} lang={lang} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}
