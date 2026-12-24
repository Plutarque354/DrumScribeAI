import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
} from "react";
import {
  Save,
  Undo2,
  Redo2,
  Download,
  Plus,
  MoreHorizontal,
  ChevronDown,
  Trash2,
  SlidersHorizontal,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Drum,
  Music2,
  Grid2x2,
  ScanLine,
  Check,
  Star,
  Pencil,
  RotateCw,
} from "lucide-react";
import {
  type Hit,
  type Project,
  type Media,
  uid,
  ins,
  clamp,
  stamp,
} from "./model";
import { bars, locate, snap, grids } from "./rhythm";
import { Kit } from "./Kit";
import { useClock, Transport } from "./player";
import { Tempo, Export, Modal, KitOptions, VideoZones } from "./Controls";
import { media, backup } from "./library";
const Score = lazy(() => import("./Score").then((x) => ({ default: x.Score })));
const Roll = lazy(() => import("./Score").then((x) => ({ default: x.Roll })));
type Params = {
  p: Project;
  save: (p: Project) => void;
  error: (s: string) => void;
  reprocess: () => void;
};
export function Studio(props: Params) {
  const [m, set] = useState<Media>();
  useEffect(() => {
    media(props.p.id)
      .then(set)
      .catch((e) => props.error(String(e)));
  }, [props.p.id]);
  return m ? (
    <Loaded {...props} m={m} />
  ) : (
    <section className="center">Opening your session…</section>
  );
}
function Loaded({ p, m, save, error, reprocess }: Params & { m: Media }) {
  const bs = useMemo(() => bars(p.map, p.duration), [p.map, p.duration]);
  const c = useClock(p, m, bs, error),
    index = locate(bs, c.t),
    bar = bs[index];
  const [modal, show] = useState(""),
    [roll, mode] = useState(false),
    [selected, select] = useState<string[]>([]),
    [pad, key] = useState(p.kit.pads.includes(38) ? 38 : p.kit.pads[0]),
    [kit, kitSet] = useState(p.kit),
    [filter, filterSet] = useState("All hits");
  const before = useRef<Project[]>([]),
    after = useRef<Project[]>([]);
  const current = useRef(p),
    position = useRef(c.t);
  position.current = c.t;
  current.current = p;
  useEffect(() => {
    const persist = () => {
      const pr = current.current;
      const pos = position.current;
      if (Math.abs(pr.position - pos) > 0.1) save({ ...pr, position: pos });
    };
    const timer = window.setInterval(persist, 4000);
    window.addEventListener("pagehide", persist);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", persist);
    };
  }, []);
  useEffect(() => {
    const practice = { rate: c.rate, mix: c.mix, a: c.a, b: c.b, loop: c.loop };
    if (JSON.stringify(p.practice) !== JSON.stringify(practice))
      save({ ...p, practice, position: c.t });
  }, [c.mix, c.rate, c.loop, c.a, c.b]);
  useEffect(() => {
    if (!c.on && Math.abs(p.position - c.t) > 0.05)
      save({ ...p, position: c.t });
  }, [c.on, c.on ? -1 : c.t]);
  const keys = useMemo(
    () => [...new Set([...p.kit.pads, ...p.hits.map((h) => h.k)])],
    [p.kit, p.hits],
  );
  const chosen = p.hits.filter((h) => selected.includes(h.id)),
    h = chosen[0];
  const edits = (obj: Partial<Project>) => {
    before.current = [...before.current.slice(-39), p];
    after.current = [];
    save({ ...p, ...obj, position: c.t, modified: Date.now() });
  };
  const undo = (forward = false) => {
    const change = (forward ? after : before).current.pop();
    if (!change) return;
    (forward ? before : after).current.push(p);
    save({
      ...change,
      practice: p.practice,
      position: c.t,
      modified: Date.now(),
    });
    select([]);
  };
  function update(ids: string[], f: (h: Hit) => Partial<Hit>) {
    edits({
      hits: p.hits
        .map((h) =>
          ids.includes(h.id) ? { ...h, ...f(h), source: "edit", conf: 1 } : h,
        )
        .sort((a, b) => a.t - b.t),
    });
  }
  const mod = (obj: Partial<Hit>) => update(selected, () => obj);
  const nudge = (sign: number) =>
    update(selected, (h) => ({
      t: clamp(h.t + sign * bs[locate(bs, h.t)].unit, 0, p.duration - 0.001),
    }));
  function del() {
    edits({ hits: p.hits.filter((h) => !selected.includes(h.id)) });
    select([]);
  }
  const pick = useCallback(
    (h: Hit, more: boolean) => {
      c.stop();
      c.seek(h.t);
      key(h.k);
      select((sel) =>
        more
          ? sel.includes(h.id)
            ? sel.filter((id) => id !== h.id)
            : [...sel, h.id]
          : [h.id],
      );
    },
    [p.duration, p.offset],
  );
  const seek = useCallback(
    (t: number) => {
      c.seek(t);
      select([]);
    },
    [p.duration, p.offset],
  );
  function add(k: number, t: number) {
    const s = snap(bs, t),
      old = p.hits.find((h) => h.k === k && snap(bs, h.t).time === s.time);
    if (old) {
      pick(old, false);
      return;
    }
    const hit: Hit = {
      id: uid(),
      t: s.time,
      raw: s.time,
      k,
      v: 92,
      conf: 1,
      source: "edit",
    };
    edits({ hits: [...p.hits, hit].sort((a, b) => a.t - b.t) });
    pick(hit, false);
    c.audition(k);
  }
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        modal ||
        document.querySelector("dialog[open]") ||
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement)?.tagName,
        )
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        c.toggle();
      }
      if (e.key === "Delete" && selected.length) {
        e.preventDefault();
        del();
      }
      if (e.key === "Escape") select([]);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo(e.shiftKey);
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const n = e.key === "ArrowRight" ? 1 : -1;
        if (selected.length) nudge(n);
        else c.seek(c.t + n / 30);
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  const open = (s: string) => {
      c.stop();
      show(s);
    },
    close = () => show("");
  const uncertain = useMemo(() => p.hits.filter((h) => h.conf < 0.6), [p.hits]);
  const graceIds = useMemo(() => {
    const seen = new Set<string>(),
      ids = new Set<string>();
    for (let i = p.hits.length - 1; i >= 0; i--) {
      const h = p.hits[i],
        id = h.k + "-" + snap(bs, h.t).time;
      if (seen.has(id)) ids.add(h.id);
      seen.add(id);
    }
    return ids;
  }, [p.hits, bs]);
  const candidates =
    filter === "Grace notes"
      ? p.hits.filter((h) => graceIds.has(h.id))
      : filter === "Uncertain"
        ? uncertain
        : filter === "Video changes"
          ? p.hits.filter((h) => h.source === "vision")
          : filter === "Off grid"
            ? p.hits.filter((h) => Math.abs(snap(bs, h.t).time - h.t) > 0.042)
            : p.hits;
  const scoreProps = {
    bs,
    hits: p.hits,
    t: c.t,
    selected,
    pick,
    seek,
    add,
    follow: c.on,
  };
  return (
    <>
      <div className="project row">
        <div className="track">
          <div className="row">
            <h1 onClick={() => open("info")}>{p.title}</h1>
            <button title="Session details" onClick={() => open("info")}>
              <Pencil size={15} />
            </button>
            <button
              title="Favorite"
              className={p.favorite ? "gold" : ""}
              onClick={() => edits({ favorite: !p.favorite })}
            >
              <Star size={16} fill={p.favorite ? "currentColor" : "none"} />
            </button>
          </div>
          <small>
            {p.artist || p.source} <span>•</span> {p.hits.length} hits{" "}
            <span>•</span> {bs.length} measures
          </small>
        </div>
        <span className="spacer" />
        <span className="local">
          <Check />
          Saved locally
        </span>
        <button className="outline tempo" onClick={() => open("tempo")}>
          {bar.bpm} BPM <b>{bar.meter}</b>
          <ChevronDown />
        </button>
        <button
          className="outline"
          title="Project options"
          onClick={() => open("more")}
        >
          <MoreHorizontal />
        </button>
        <button className="primary" onClick={() => open("export")}>
          <Download />
          Export
          <ChevronDown />
        </button>
      </div>
      {p.warning && <div className="warn">{p.warning}</div>}
      <div className="deck">
        <div className="topPair">
          {c.video}
          <div className="instrument">
            <div className="row overlay">
              <span className="tag">
                <i /> VIRTUAL KIT
              </span>
              <span className="spacer" />
              <button
                title="Kit settings"
                onClick={() => {
                  kitSet(p.kit);
                  open("kit");
                }}
              >
                <SlidersHorizontal />
              </button>
            </div>
            <Kit
              kit={p.kit}
              hits={p.hits}
              t={c.t}
              onPad={(k) => {
                key(k);
                c.audition(k);
                select([]);
              }}
              selected={pad}
            />
            <span className="kitName">{ins(pad)[1]}</span>
          </div>
        </div>
        <Transport c={c} p={p} bar={bar} />
      </div>
      <div className="editor">
        <div className="row editrow">
          <div className="seg">
            <button
              className={!roll ? "active" : ""}
              onClick={() => mode(false)}
            >
              <Music2 />
              Notation
            </button>
            <button className={roll ? "active" : ""} onClick={() => mode(true)}>
              <Grid2x2 />
              Piano roll
            </button>
          </div>
          <span className="divider" />
          <button
            title="Undo"
            disabled={!before.current.length}
            onClick={() => undo()}
          >
            <Undo2 />
          </button>
          <button
            title="Redo"
            disabled={!after.current.length}
            onClick={() => undo(true)}
          >
            <Redo2 />
          </button>
          <label>
            Grid
            <select
              value={p.map.grid}
              onChange={(e) =>
                edits({ map: { ...p.map, grid: +e.target.value } })
              }
            >
              {Object.entries(grids).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <span className="spacer" />
          <button
            className="reviewBtn"
            onClick={() => {
              filterSet(uncertain.length ? "Uncertain" : "All hits");
              open("review");
            }}
          >
            <AlertCircle />
            Review <b>{uncertain.length}</b>
          </button>
          <select
            aria-label="Instrument to add"
            value={pad}
            onChange={(e) => key(+e.target.value)}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {ins(k)[1]}
              </option>
            ))}
          </select>
          <button className="outline" onClick={() => add(pad, c.t)}>
            <Plus />
            Add hit
          </button>
        </div>
        {h && (
          <div className="row inspect wrap">
            <strong>
              {chosen.length > 1
                ? chosen.length + " selected"
                : Math.round(h.conf * 100) + "% · " + h.t.toFixed(3) + " s"}
            </strong>
            <select
              aria-label="Reassign instrument"
              value={h.k}
              onChange={(e) => {
                key(+e.target.value);
                mod({ k: +e.target.value });
              }}
            >
              {keys.map((k) => (
                <option value={k} key={k}>
                  {ins(k)[1]}
                </option>
              ))}
            </select>
            <button title="Move earlier" onClick={() => nudge(-1)}>
              <ArrowLeft />
            </button>
            <button title="Move later" onClick={() => nudge(1)}>
              <ArrowRight />
            </button>
            <label>
              Velocity
              <input
                type="number"
                min="1"
                max="127"
                value={h.v}
                onChange={(e) => mod({ v: clamp(+e.target.value, 1, 127) })}
              />
            </label>
            <label>
              Length
              <select
                value={h.len || 0}
                onChange={(e) => mod({ len: +e.target.value })}
              >
                {[0, 1, 2, 4, 8, 16].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + " steps" : "Auto"}
                  </option>
                ))}
              </select>
            </label>
            <button
              className={h.accent ? "chosen" : ""}
              onClick={() =>
                mod({ accent: !h.accent, ghost: false, v: h.accent ? 92 : 118 })
              }
            >
              Accent
            </button>
            <button
              className={h.ghost ? "chosen" : ""}
              onClick={() =>
                mod({ ghost: !h.ghost, accent: false, v: h.ghost ? 92 : 35 })
              }
            >
              Ghost
            </button>
            <button title="Delete hit" className="danger" onClick={del}>
              <Trash2 />
            </button>
            <button onClick={() => select([])}>Done</button>
          </div>
        )}
        <div className="printTitle">
          <h1>{p.title}</h1>
          {p.artist} · Drums
        </div>
        <Suspense fallback={<div className="center">Engraving score…</div>}>
          {roll ? (
            <Roll
              {...scoreProps}
              keys={keys}
              move={(ids, k, t) => update(ids, () => ({ k, t }))}
            />
          ) : (
            <Score {...scoreProps} />
          )}
        </Suspense>
      </div>
      <footer>
        <span>
          {p.mode} ·{" "}
          {p.mode === "Maximum"
            ? "ADTOF + O&F"
            : p.mode === "Fast"
              ? "Spectral"
              : p.model.toUpperCase()}
        </span>
        <span>
          Space to play · Shift-click to select several notes · Arrows to move
        </span>
      </footer>
      {modal === "tempo" && (
        <Tempo
          t={c.t}
          bar={bar.bar}
          p={p}
          close={close}
          apply={(map) => edits({ map })}
        />
      )}
      {modal === "export" && (
        <Export
          p={p}
          m={m}
          close={close}
          print={() => {
            mode(false);
            close();
            setTimeout(() => window.print(), 600);
          }}
        />
      )}
      {modal === "kit" && (
        <Modal title="Customize" close={close}>
          <KitOptions kit={kit} change={kitSet} />
          <button
            className="primary"
            disabled={!kit.pads.length}
            onClick={() => {
              edits({ kit });
              key(kit.pads[0]);
              close();
            }}
          >
            Apply kit
          </button>
          <small>
            Existing hits stay in the score. Reprocess to constrain new
            detections.
          </small>
        </Modal>
      )}
      {modal === "vision" && (
        <VideoZones
          m={m}
          p={p}
          t={c.t}
          close={close}
          apply={(hits, zones) => {
            edits({ hits, zones });
            filterSet("Video changes");
            setTimeout(() => show("review"), 0);
          }}
        />
      )}
      {modal === "more" && (
        <Modal title="Project options" close={close}>
          <div className="formats">
            <button onClick={() => open("info")}>
              <Pencil />
              Session details
            </button>
            <button
              onClick={() => {
                kitSet(p.kit);
                open("kit");
              }}
            >
              <Drum />
              Configure kit
            </button>
            {p.video && !p.youtube ? (
              <button onClick={() => open("vision")}>
                <ScanLine />
                Analyze video strike zones
              </button>
            ) : (
              <small>Import a local video to mark strike zones.</small>
            )}
            <button
              onClick={() => {
                close();
                reprocess();
              }}
            >
              <RotateCw />
              Reprocess recording
            </button>
            <button onClick={() => backup(p).catch((e) => error(String(e)))}>
              <Save />
              Download backup
            </button>
          </div>
        </Modal>
      )}
      {modal === "info" && (
        <Modal title="Session details" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              edits({
                title: String(f.get("title")).trim() || p.title,
                artist: String(f.get("artist")),
                folder: String(f.get("folder")),
                offset: Number(f.get("offset") || 0),
              });
              close();
            }}
          >
            <label>
              Title
              <input name="title" required defaultValue={p.title} />
            </label>
            <label>
              Artist
              <input name="artist" defaultValue={p.artist} />
            </label>
            <label>
              Folder
              <input
                name="folder"
                placeholder="Create or move to a folder"
                defaultValue={p.folder}
              />
            </label>
            {p.youtube && (
              <label>
                Video offset (s)
                <input
                  type="number"
                  name="offset"
                  step=".01"
                  defaultValue={p.offset}
                />
              </label>
            )}
            <small>
              {p.source} · {stamp(p.duration)} · Added{" "}
              {new Date(p.created).toLocaleDateString()}
            </small>
            <button type="submit" className="primary">
              Save changes
            </button>
          </form>
        </Modal>
      )}
      {modal === "review" && (
        <Modal title="Review detected hits" close={close}>
          <select value={filter} onChange={(e) => filterSet(e.target.value)}>
            {[
              "All hits",
              "Uncertain",
              "Off grid",
              "Grace notes",
              "Video changes",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <small>
            Confidence is a relative score. Amber marks scores below 60%.
            Off-grid hits sit over 42 ms from the nearest grid point. Choose a
            hit to edit it. Repeated strokes on one pad within a grid cell are
            grouped as grace notes.
          </small>
          <div className="reviewList">
            {candidates.length === 0 && <p>No hits match this filter.</p>}
            {candidates.map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  pick(h, false);
                  close();
                }}
              >
                <small>{h.t.toFixed(3)} s</small>
                {ins(h.k)[1]}
                <span className="spacer" />
                <small>{h.source}</small>
                <b className={h.conf < 0.6 ? "gold" : ""}>
                  {Math.round(h.conf * 100)}%
                </b>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
