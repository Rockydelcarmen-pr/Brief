// First screen: pick a project folder (the Blog, PROMESA-Visualizer…) or reopen a recent one.
// If the folder has no brief yet, offer to start one.

import { useState } from "react";
import ThemePicker from "./ThemePicker";
import { createBrief, FileError, forgetFolder, hasBrief, isDesktop, pickFolder, recentFolders, rememberFolder, type Root } from "../files";

export default function Home({ onOpen, error }: { onOpen: (r: Root) => void; error: string | null }) {
  const [recent, setRecent] = useState<Root[]>(recentFolders);
  const [pending, setPending] = useState<Root | null>(null); // folder with no brief yet
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function choose(root: Root) {
    setMsg(null);
    try {
      const exists = await hasBrief(root);
      rememberFolder(root);
      setRecent(recentFolders());
      if (exists) onOpen(root);
      else {
        setPending(root);
        setName(root.name);
      }
    } catch (e) {
      if (e instanceof FileError && e.kind === "notAllowed") {
        // Access to a recent folder wasn't remembered: ask for it again, starting in that folder.
        const again = await pickFolder(root.path);
        if (again) await choose(again);
        return;
      }
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  async function pick() {
    try {
      const root = await pickFolder();
      if (root) await choose(root);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  if (!isDesktop())
    return (
      <div className="home">
        <h1>Brief</h1>
        <p>This is the Brief desktop app's interface running in a browser, where it can't reach your files.</p>
        <p>Open the installed Brief app, or run <code>npm run tauri dev</code> in the Brief folder.</p>
      </div>
    );

  return (
    <div className="home">
      <h1>Brief</h1>
      <p className="home__lede">
        Plan pages and sections for a site in plain words. Each project's brief is saved in a <code>brief/</code> folder
        inside its repo, where Claude reads it and builds what you describe.
      </p>

      {pending ? (
        <form
          className="home__card"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await createBrief(pending, name.trim() || pending.name);
              onOpen(pending);
            } catch (err) {
              setMsg(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          <p>
            <strong>{pending.name}</strong> doesn't have a brief yet. Start one? This creates <code>{pending.name}\brief\</code>.
          </p>
          <label className="field">
            <span>Project name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <div className="row">
            <button type="submit" className="primary">Start the brief</button>
            <button type="button" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </form>
      ) : (
        <button className="primary big" onClick={pick}>Open a project folder…</button>
      )}

      {recent.length > 0 && !pending && (
        <div className="home__recent">
          <h2>Recent</h2>
          {recent.map((r) => (
            <div key={r.path} className="recent">
              <button className="recent__open" onClick={() => choose(r)} title={r.path}>
                {r.name} <span className="muted recent__path">{r.path}</span>
              </button>
              <button
                className="ghost"
                title="Remove from this list (the folder isn't touched)"
                onClick={() => {
                  forgetFolder(r.path);
                  setRecent(recentFolders());
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {(msg || error) && <p className="home__error">{msg || error}</p>}
      <p className="home__hint">Pick the project's top folder, e.g. <code>Github\Blog</code>, not its <code>brief</code> folder.</p>
      <ThemePicker />
    </div>
  );
}
