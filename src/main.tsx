import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Library,
  AudioLines,
  Settings2,
  Sun,
  Moon,
  Plus,
  UploadCloud,
  Search,
  Star,
  Copy,
  Trash2,
  Download,
  Activity,
  FolderPlus,
  ArrowUpDown,
  X,
  FileMusic,
  Play,
} from "lucide-react";
import {
  defaults,
  type Project,
  type Settings,
  stamp,
  base,
  uid,
} from "./model";
import {
  list,
  store,
  remove,
  media,
  backup,
  restore,
  transcribe,
  urlFor,
  youtubeId,
} from "./library";
import { Studio } from "./Studio";
import { KitOptions, Quality, Modal } from "./Controls";
import "@fontsource-variable/inter/index.css";
import "./style.css";
const tabNames = ["Dashboard", "My Library", "Studio", "Settings"];
const icons = [LayoutDashboard, Library, AudioLines, Settings2];
type Job = { name: string; stage: string; ratio: number; eta: string };
function Import({
  initial,
  previous,
  submit,
  close,
  dropped,
}: {
  initial: Settings;
  previous?: Project;
  submit: (files: File[], s: Settings, id: string) => void;
  close: () => void;
  dropped: File[];
}) {
  const [s, set] = useState(initial),
    [files, choose] = useState<File[]>(dropped),
    [url, link] = useState(""),
    [err, error] = useState(""),
    input = useRef<HTMLInputElement>(null);
  return (
    <Modal
      title={previous ? "Reprocess " + previous.title : "Import a recording"}
      close={close}
    >
      {previous ? (
        <small>
          This replaces the existing analysis and edits. Download a backup from
          Project options first to keep this version.
        </small>
      ) : (
        <>
          <input
            hidden
            ref={input}
            type="file"
            multiple
            accept="audio/*,video/*,.mp4,.mov,.webm,.m4a,.flac,.mp3,.wav,.zip"
            onChange={(e) => choose(Array.from(e.target.files || []))}
          />
          <button
            className="drop"
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              choose(Array.from(e.dataTransfer.files));
            }}
          >
            <UploadCloud />
            {files.length
              ? files.map((f) => f.name).join(", ")
              : "Drop audio or video here, or browse"}
            <small>MP4, MOV, WEBM, MP3, WAV, FLAC, M4A or project ZIP</small>
          </button>
          <input
            type="url"
            aria-label="YouTube link"
            placeholder="YouTube URL (optional)"
            value={url}
            onChange={(e) => link(e.target.value)}
          />
          {url && (
            <small>
              Attach one authorized audio track above. The muted YouTube player
              will follow it. Adjust video offset in Session details.
            </small>
          )}
        </>
      )}
      <Quality s={s} set={set} />
      {err && <b className="danger">{err}</b>}
      <button
        className="primary"
        disabled={(!previous && !files.length) || !s.kit.pads.length}
        onClick={() => {
          try {
            const id = youtubeId(url);
            if (id && files.length !== 1)
              throw Error("Choose just one matching recording.");
            submit(files, s, id);
          } catch (e) {
            error(String(e));
          }
        }}
      >
        {previous
          ? "Replace analysis"
          : files.length === 1 && files[0].name.endsWith(".zip")
            ? "Restore project"
            : "Transcribe" +
              (files.length > 1 ? " " + files.length + " files" : "")}
      </button>
      <small>
        Recordings stay in this browser. Use project backups before clearing
        site data.
      </small>
    </Modal>
  );
}
function Preferences({ s, set }: { s: Settings; set: (s: Settings) => void }) {
  const [space, quota] = useState(""),
    [health, msg] = useState("");
  useEffect(() => {
    navigator.storage
      ?.estimate()
      .then((x) =>
        quota(
          ((x.usage || 0) / 1e6).toFixed(1) +
            " MB used of " +
            ((x.quota || 0) / 1e9).toFixed(1) +
            " GB available to this site",
        ),
      );
  }, []);
  return (
    <>
      <h1>Settings</h1>
      <div className="prefs">
        <section>
          <h3>Default processing</h3>
          <Quality s={s} set={set} />
          <hr />
          <h3>Local engine</h3>
          <label>
            Address
            <input
              value={s.url}
              onChange={(e) => set({ ...s, url: e.target.value })}
            />
          </label>
          <button
            className="outline"
            onClick={async () => {
              try {
                msg("Connecting…");
                const r = await fetch(urlFor(s.url) + "/health", {
                  signal: AbortSignal.timeout(5000),
                });
                const h = await r.json();
                msg(
                  h.separation
                    ? "Ready · FFmpeg and Demucs"
                    : "Ready · FFmpeg only",
                );
              } catch {
                msg(
                  "No connection. Start the local engine and check your browser permissions.",
                );
              }
            }}
          >
            <Activity />
            Check connection
          </button>
          <small>
            {health || "Optional for file conversion and source separation."}
          </small>
          <a
            href="https://github.com/Plutarque354/DrumScribeAI#run-on-windows"
            target="_blank"
            rel="noreferrer"
          >
            Windows setup instructions ↗
          </a>
        </section>
        <section>
          <KitOptions kit={s.kit} change={(kit) => set({ ...s, kit })} />
          <hr />
          <h3>Browser storage</h3>
          <small>{space}</small>
          <button
            className="outline"
            onClick={async () =>
              alert(
                (await navigator.storage?.persist())
                  ? "Persistent storage granted."
                  : "Browser did not grant persistent storage. Keep project backups.",
              )
            }
          >
            Request persistent storage
          </button>
          <small>
            Remove projects in My Library to free space. Each site and browser
            profile has separate storage.
          </small>
          <label>
            <input
              type="checkbox"
              checked={s.light}
              onChange={() => set({ ...s, light: !s.light })}
            />{" "}
            Light theme
          </label>
          <a
            href="https://github.com/Plutarque354/DrumScribeAI/tree/main/public/licenses"
            target="_blank"
            rel="noreferrer"
          >
            Model and library notices ↗
          </a>
        </section>
      </div>
    </>
  );
}
function App() {
  const [s, change] = useState<Settings>(
    () => JSON.parse(localStorage.getItem("ds-settings") || "null") || defaults,
  );
  const [revision, bump] = useState(0);
  const [page, tab] = useState(2),
    [projects, set] = useState<Project[]>([]),
    [id, choose] = useState(""),
    [err, error] = useState(""),
    [modal, show] = useState(""),
    [files, drop] = useState<File[]>([]),
    [job, jobs] = useState<Job>(),
    [loaded, ready] = useState(false);
  const [q, search] = useState(""),
    [sort, by] = useState("modified"),
    [dir, rev] = useState(-1),
    [folder, filter] = useState("All"),
    [folders, dirs] = useState<string[]>(() =>
      JSON.parse(localStorage.getItem("ds-folders") || "[]"),
    );
  const p = projects.find((x) => x.id === id);
  const open = (p: Project) => {
    choose(p.id);
    tab(2);
    localStorage.setItem("ds-last", p.id);
  };
  function save(p: Project) {
    set((all) => all.map((x) => (x.id === p.id ? p : x)));
    store(p).catch(() =>
      error("Autosave failed. Download a backup and check available storage."),
    );
  }
  const add = (p: Project) =>
    set((all) => [p, ...all.filter((x) => x.id !== p.id)]);
  function configure(v: Settings) {
    change(v);
    localStorage.setItem("ds-settings", JSON.stringify(v));
  }
  async function run(
    files: File[],
    options: Settings,
    youtube = "",
    demo = false,
    prev?: Project,
  ) {
    show("");
    error("");
    let first: Project | undefined;
    const failures: string[] = [];
    for (const [i, file] of files.entries()) {
      let last = performance.now(),
        baseProgress = 0.16;
      try {
        const pr = file.name.toLowerCase().endsWith(".zip")
          ? await restore(file)
          : await transcribe(
              file,
              options,
              youtube,
              (stage, ratio) => {
                if (ratio <= 0.16) {
                  last = performance.now();
                  baseProgress = ratio;
                }
                const remaining =
                  (((performance.now() - last) / 1000) * (0.96 - ratio)) /
                  (ratio - baseProgress);
                jobs({
                  name:
                    file.name +
                    (files.length > 1
                      ? " · " + (i + 1) + " of " + files.length
                      : ""),
                  stage,
                  ratio,
                  eta:
                    ratio > 0.2 && remaining > 1 && Number.isFinite(remaining)
                      ? " · about " + Math.ceil(remaining) + "s left"
                      : "",
                });
              },
              demo,
              prev,
            );
        add(pr);
        first ??= pr;
      } catch (e) {
        failures.push(file.name + " — " + String(e));
      }
    }
    jobs(undefined);
    if (first) {
      if (prev) bump((n) => n + 1);
      localStorage.setItem("ds-boot", "yes");
      open(first);
    }
    if (failures.length) {
      error(failures.join(" / "));
      if (!first && !prev) tab(0);
    }
  }
  async function example() {
    const resp = await fetch(base() + "studio-take.mp3");
    if (!resp.ok)
      throw Error("Demo audio unavailable. Import your own recording.");
    await run(
      [
        new File([await resp.blob()], "Studio Take.mp3", {
          type: "audio/mpeg",
        }),
      ],
      defaults,
      "",
      true,
    );
  }
  useEffect(() => {
    list()
      .then(async (all) => {
        set(all);
        const last =
          all.find((a) => a.id === localStorage.getItem("ds-last")) || all[0];
        if (last) open(last);
        else if (!localStorage.getItem("ds-boot")) await example();
        else tab(0);
      })
      .catch((e) => {
        error(String(e));
        tab(0);
      })
      .finally(() => ready(true));
  }, []);
  const start = (f: File[] = []) => {
    if (job) return;
    drop(f);
    show("new");
  };
  const displayed = projects
    .filter(
      (x) =>
        page === 0 ||
        ((folder === "All" ||
          (folder === "Favorites" ? x.favorite : folder === x.folder)) &&
          (x.title + " " + x.artist + " " + x.source)
            .toLowerCase()
            .includes(q.toLowerCase())),
    )
    .sort((a, b) => {
      const val = (x: Project) =>
        page === 0
          ? x.modified
          : sort === "bpm"
            ? x.map.bpm
            : x[
                sort as "modified" | "title" | "artist" | "duration" | "created"
              ];
      return (
        (page === 0 ? -1 : dir) *
        String(val(a)).localeCompare(String(val(b)), undefined, {
          numeric: true,
        })
      );
    })
    .slice(0, page === 0 ? 4 : projects.length);
  const importButton = (
    <button
      className="import"
      disabled={!!job || !loaded}
      onClick={() => start()}
    >
      <Plus />
      Import
    </button>
  );
  return (
    <div
      className={"app " + (s.light ? "light" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length)
          start(Array.from(e.dataTransfer.files));
      }}
    >
      <header>
        <nav className="row">
          <button className="brand" onClick={() => tab(0)}>
            <img src={base() + "mark.svg"} />
            DrumScribe <b>AI</b>
          </button>
          <div className="tabs row">
            {tabNames.map((t, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={i}
                  className={page === i ? "here" : ""}
                  onClick={() => tab(i)}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </div>
          <span className="spacer" />
          <button
            className="theme"
            title="Toggle theme"
            onClick={() => configure({ ...s, light: !s.light })}
          >
            {s.light ? <Moon /> : <Sun />}
          </button>
          {importButton}
        </nav>
      </header>
      <main>
        {err && (
          <div role="alert" className="row warn">
            {err}
            <span className="spacer" />
            <button onClick={() => error("")}>
              <X />
            </button>
          </div>
        )}
        {job && (
          <section className="job">
            <div className="row">
              <Activity />
              <strong>{job.name}</strong>
              <span className="spacer" />
              {job.stage}
              {job.eta} · {Math.round(job.ratio * 100)}%
            </div>
            <progress max="1" value={job.ratio} />
          </section>
        )}
        {page === 2 &&
          (!loaded && !p ? (
            <section className="hero">
              <AudioLines />
              <h1>Analyzing Studio Take</h1>
              <p>
                Loading the drum model and transcribing the demo in your
                browser.
              </p>
            </section>
          ) : p ? (
            <Studio
              key={p.id + revision + p.created + (p.stems ? "s" : "")}
              p={p}
              save={save}
              error={error}
              reprocess={() => show("redo")}
            />
          ) : (
            <section className="hero">
              <h1>Start a session</h1>
              {importButton}
            </section>
          ))}
        {page === 3 && <Preferences s={s} set={configure} />}

        {page < 2 && (
          <>
            {page === 0 ? (
              <>
                <section
                  className="hero"
                  style={{
                    backgroundImage:
                      "linear-gradient(90deg,#101114f5 0%,#101114af 37%,transparent 94%),url(" +
                      base() +
                      "session.webp)",
                  }}
                >
                  <small>DRUMSCRIBE &nbsp; / &nbsp; DASHBOARD</small>
                  <h1>Transcribe a performance</h1>
                  <p>
                    Drop recordings here or choose audio, video or a project
                    backup.
                  </p>
                  <div className="row">
                    {importButton}
                    <button
                      onClick={() => example().catch((e) => error(String(e)))}
                      disabled={!!job}
                    >
                      <Play />
                      Analyze demo
                    </button>
                  </div>
                </section>
                <div className="row sub">
                  <h2>Recent sessions</h2>
                  <small>
                    {projects.length} projects · {job ? 1 : 0} active
                  </small>
                  <span className="spacer" />
                  <button onClick={() => tab(1)}>View library →</button>
                </div>
              </>
            ) : (
              <>
                <div className="row sub">
                  <h1>My Library</h1>
                  <small>{projects.length} projects</small>
                  <span className="spacer" />
                  <button
                    className="outline"
                    onClick={() => {
                      const f = prompt("New folder name")?.trim();
                      if (f && !["All", "Favorites"].includes(f)) {
                        const all = [...new Set([...folders, f])];
                        dirs(all);
                        localStorage.setItem("ds-folders", JSON.stringify(all));
                        filter(f);
                      }
                    }}
                  >
                    <FolderPlus />
                    New folder
                  </button>
                </div>
                <div className="row wrap libFilters">
                  <Search />
                  <input
                    placeholder="Search title, artist or file"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  <span className="spacer" />
                  <select
                    value={folder}
                    onChange={(e) => filter(e.target.value)}
                  >
                    {[
                      ...new Set([
                        "All",
                        "Favorites",
                        ...folders,
                        ...projects.map((x) => x.folder).filter(Boolean),
                      ]),
                    ].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Sort library"
                    value={sort}
                    onChange={(e) => by(e.target.value)}
                  >
                    {Object.entries({
                      modified: "Last edited",
                      created: "Date added",
                      title: "Title",
                      artist: "Artist",
                      bpm: "BPM",
                      duration: "Duration",
                    }).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button title="Reverse order" onClick={() => rev(-dir)}>
                    <ArrowUpDown />
                  </button>
                </div>
              </>
            )}
            <div className="cards">
              {displayed.map((x) => (
                <section className="card" key={x.id}>
                  <button className="thumb" onClick={() => open(x)}>
                    <img src={x.cover || base() + "session.webp"} />
                    <span>{stamp(x.duration)}</span>
                  </button>
                  <div>
                    <button className="title" onClick={() => open(x)}>
                      {x.title}
                    </button>
                    <small>{x.artist || x.source}</small>
                    <p>
                      {x.map.bpm} BPM · {x.map.meter} · {x.hits.length} hits
                    </p>
                    <small>
                      {x.folder ? x.folder + " · " : ""}Edited{" "}
                      {new Date(x.modified).toLocaleDateString()}
                    </small>
                    <div className="row">
                      <button
                        title="Favorite"
                        className={x.favorite ? "gold" : ""}
                        onClick={() => save({ ...x, favorite: !x.favorite })}
                      >
                        <Star fill={x.favorite ? "currentColor" : "none"} />
                      </button>
                      <select
                        aria-label="Move to folder"
                        value={x.folder}
                        onChange={(e) => save({ ...x, folder: e.target.value })}
                      >
                        {[
                          ...new Set([
                            "",
                            ...folders,
                            ...projects.map((x) => x.folder),
                          ]),
                        ].map((f) => (
                          <option key={f} value={f}>
                            {f || "Unfiled"}
                          </option>
                        ))}
                      </select>
                      <span className="spacer" />
                      <button
                        title="Duplicate"
                        onClick={async () => {
                          try {
                            const n = {
                              ...x,
                              id: uid(),
                              created: Date.now(),
                              modified: Date.now(),
                              title: x.title + " copy",
                            };
                            await store(n, await media(x.id));
                            add(n);
                          } catch (e) {
                            error(String(e));
                          }
                        }}
                      >
                        <Copy />
                      </button>
                      <button
                        title="Backup"
                        onClick={() => backup(x).catch((e) => error(String(e)))}
                      >
                        <Download />
                      </button>
                      <button
                        title="Delete"
                        onClick={async () => {
                          if (
                            confirm(
                              "Delete “" +
                                x.title +
                                "” and its recording from this browser?",
                            )
                          ) {
                            await remove(x.id);
                            set((all) => all.filter((a) => a.id !== x.id));
                            if (id === x.id)
                              choose(
                                projects.find((a) => a.id !== x.id)?.id || "",
                              );
                          }
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                </section>
              ))}
            </div>
            {!displayed.length && (
              <section className="center">
                <FileMusic />
                <p>
                  No sessions here yet. Import a recording or change your
                  filters.
                </p>
              </section>
            )}
          </>
        )}
      </main>
      {modal && (
        <Import
          initial={
            modal === "redo" && p
              ? {
                  ...s,
                  mode: p.mode,
                  model: p.model,
                  separate: p.stems,
                  kit: p.kit,
                }
              : s
          }
          previous={modal === "redo" ? p : undefined}
          dropped={modal === "redo" ? [] : files}
          close={() => show("")}
          submit={async (f, v, y) => {
            if (modal === "redo" && p) {
              const m = await media(p.id);
              if (m)
                await run(
                  [new File([m.file], p.source, { type: m.file.type })],
                  v,
                  p.youtube,
                  false,
                  p,
                );
            } else await run(f, v, y);
          }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
