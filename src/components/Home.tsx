// First screen: pick a project folder (the Blog, PROMESA-Visualizer…) or reopen a recent one.
// If the folder has no brief yet, offer to start one.

import { useEffect, useState } from "react";
import { createBrief, ensurePermission, forgetFolder, hasBrief, recentFolders, rememberFolder, supported } from "../files";

export default function Home({ onOpen, error }: { onOpen: (h: FileSystemDirectoryHandle) => void; error: string | null }) {
  const [recent, setRecent] = useState<FileSystemDirectoryHandle[]>([]);
  const [pending, setPending] = useState<FileSystemDirectoryHandle | null>(null); // folder with no brief yet
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    recentFolders().then(setRecent).catch(() => setRecent([]));
  }, []);

  async function choose(h: FileSystemDirectoryHandle) {
    setMsg(null);
    if (!(await ensurePermission(h))) {
      setMsg("The browser didn't get permission to edit that folder.");
      return;
    }
    await rememberFolder(h);
    if (await hasBrief(h)) onOpen(h);
    else {
      setPending(h);
      setName(h.name);
    }
  }

  async function pick() {
    try {
      await choose(await window.showDirectoryPicker({ mode: "readwrite", id: "brief-project" }));
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // closed the picker
      setMsg(e instanceof Error ? e.message : String(e));
    }
  }

  if (!supported())
    return (
      <div className="home">
        <h1>Brief</h1>
        <p>This browser can't edit folders on your computer. Open it in Microsoft Edge or Chrome.</p>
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
            await createBrief(pending, name.trim() || pending.name);
            onOpen(pending);
          }}
        >
          <p>
            <strong>{pending.name}</strong> doesn't have a brief yet. Start one? This creates <code>{pending.name}/brief/</code>.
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
          {recent.map((h) => (
            <div key={h.name} className="recent">
              <button className="recent__open" onClick={() => choose(h)}>{h.name}</button>
              <button
                className="ghost"
                title="Remove from this list (the folder isn't touched)"
                onClick={async () => {
                  await forgetFolder(h.name);
                  setRecent((r) => r.filter((x) => x.name !== h.name));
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
    </div>
  );
}
