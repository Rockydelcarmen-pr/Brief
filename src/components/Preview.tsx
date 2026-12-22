// Right column, "Preview": the real site, at the page you're editing (decision 0005).
// It's the site's own dev server shown in a frame, so it's exactly what you'd see in a browser. The site
// reloads itself when its code changes, and (with the brief-preview hook, decision 0006) when you edit text.

import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { previewUrl, type Page, type Project } from "../brief";
import type { Root } from "../files";

type State = "checking" | "off" | "starting" | "on" | "failed";
const START_TIMEOUT_MS = 90_000;

export default function Preview({ root, project, page }: { root: Root; project: Project; page: Page }) {
  const [lang, setLang] = useState<"en" | "es">("en");
  const [state, setState] = useState<State>("checking");
  const [ours, setOurs] = useState(false); // did Brief start the server (so Stop applies)?
  const [reloads, setReloads] = useState(0);
  const startedAt = useRef(0);

  const template = lang === "es" ? project.previewEs || project.previewEn : project.previewEn;
  const url = previewUrl(template, page.route);

  const status = () => invoke<[boolean, boolean]>("preview_status", { root: root.path, url });

  // Is the site already running (started by Brief or by you in a terminal)?
  useEffect(() => {
    if (!url) return;
    let alive = true;
    status().then(([up, mine]) => {
      if (!alive) return;
      setOurs(mine);
      setState(up ? "on" : mine ? "starting" : "off");
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root.path, url]);

  // While starting, check every second until the site answers.
  useEffect(() => {
    if (state !== "starting") return;
    const t = setInterval(async () => {
      const [up] = await status();
      if (up) setState("on");
      else if (Date.now() - startedAt.current > START_TIMEOUT_MS) setState("failed");
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, url]);

  async function start() {
    try {
      await invoke("preview_start", { root: root.path });
      startedAt.current = Date.now();
      setOurs(true);
      setState("starting");
    } catch (e) {
      const err = e as { message?: string };
      alert(err.message ?? String(e));
    }
  }

  async function stop() {
    await invoke("preview_stop", { root: root.path });
    setOurs(false);
    setState("off");
  }

  if (!project.previewEn)
    return (
      <div className="preview__empty">
        <p>This project has no preview address yet.</p>
        <p className="muted">Add it under <strong>Settings &amp; styles</strong>, e.g. <code>http://localhost:4321{"{route}"}</code>.</p>
      </div>
    );

  return (
    <div className="preview">
      <div className="preview__bar">
        <div className="seg" role="group" aria-label="Language">
          <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
          <button aria-pressed={lang === "es"} onClick={() => setLang("es")}>ES</button>
        </div>
        <code className="preview__url" title={url}>{url.replace(/^http:\/\//, "")}</code>
        {state === "on" && <button className="ghost" title="Reload" onClick={() => setReloads((n) => n + 1)}>↻</button>}
        {ours && (state === "on" || state === "starting") && <button className="ghost" onClick={stop}>Stop</button>}
      </div>

      {state === "on" ? (
        <iframe key={`${url}#${reloads}`} className="preview__frame" src={url} title={`Preview of ${page.title.en}`} />
      ) : (
        <div className="preview__empty">
          {state === "checking" && <p className="muted">Looking for the site…</p>}
          {state === "off" && (
            <>
              <p>The site isn't running.</p>
              <button className="primary" onClick={start}>Start the site</button>
              <p className="muted">Runs <code>npm run dev</code> in {root.name}. Brief stops it when you close Brief.</p>
            </>
          )}
          {state === "starting" && <p className="muted">Starting the site… this can take a few seconds.</p>}
          {state === "failed" && (
            <>
              <p>The site didn't start within 90 seconds.</p>
              <p className="muted">
                Try <code>npm run dev</code> in {root.name} in a terminal to see the error, and check the preview address
                in settings.
              </p>
              <button onClick={() => { stop(); }}>Reset</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
