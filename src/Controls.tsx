import { useState, useRef, useEffect } from "react";
import { X, Trash2, Plus, Download, Check } from "lucide-react";
import {
  type Settings,
  type Kit,
  type Project,
  type MapInfo,
  type Media,
  standard,
  ins,
  instruments,
  clamp,
  type Hit,
  stamp,
} from "./model";
import { vision } from "./vision";
import { grids, meters } from "./rhythm";
import { safeName, backup } from "./library";
import { midi, xml, positions, save } from "./formats";
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <span className="spacer" />
          <button title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function KitOptions({
  kit,
  change,
}: {
  kit: Kit;
  change: (k: Kit) => void;
}) {
  return (
    <>
      <div className="row">
        <h3>Drum kit</h3>
        <span className="spacer" />
        <button className="outline" onClick={() => change(standard)}>
          Reset five-piece
        </button>
      </div>
      <div className="pads">
        {instruments.map(([k, l]) => (
          <button
            key={k}
            className={kit.pads.includes(k) ? "chosen" : ""}
            onClick={() =>
              change({
                ...kit,
                pads: kit.pads.includes(k)
                  ? kit.pads.filter((n) => n !== k)
                  : [...kit.pads, k],
              })
            }
          >
            {kit.pads.includes(k) && <Check />}
            {l}
          </button>
        ))}
      </div>
      <div className="row">
        <label>
          <input
            type="checkbox"
            checked={kit.left}
            onChange={(e) => change({ ...kit, left: e.target.checked })}
          />{" "}
          Left-handed
        </label>
        <label>
          <input
            type="checkbox"
            checked={kit.double}
            onChange={(e) => change({ ...kit, double: e.target.checked })}
          />{" "}
          Double pedal
        </label>
      </div>
      <small>
        Enabled instruments constrain new analysis. The editor supports more
        articulations than the models can identify.
      </small>
    </>
  );
}
export function Quality({
  s,
  set,
}: {
  s: Settings;
  set: (s: Settings) => void;
}) {
  return (
    <>
      <div className="row modes">
        {(["Fast", "High", "Maximum"] as const).map((mode, i) => (
          <button
            key={mode}
            className={s.mode === mode ? "chosen" : ""}
            onClick={() => set({ ...s, mode })}
          >
            {mode}
            <small>
              {
                [
                  "3 bands · quick draft",
                  "1 neural model · CPU",
                  "2 models · slower",
                ][i]
              }
            </small>
          </button>
        ))}
      </div>
      {s.mode === "High" && (
        <select
          value={s.model}
          onChange={(e) =>
            set({ ...s, model: e.target.value as Settings["model"] })
          }
        >
          <option value="adtof">ADTOF · full mix or isolated drums</option>
          <option value="oaf">Onsets & Frames · isolated drums</option>
        </select>
      )}
      <small>
        {s.mode === "Fast"
          ? "Rough kick, snare and hat estimates."
          : s.mode === "Maximum" || s.model === "adtof"
            ? "ADTOF is for noncommercial use. Kick, snare, toms, hi-hats and cymbals are broad families."
            : "Eight outputs including toms, ride and crash. Quiet hats can be missed."}
      </small>
      <label>
        <input
          type="checkbox"
          checked={s.separate}
          onChange={(e) => set({ ...s, separate: e.target.checked })}
        />{" "}
        Isolate drums first with Demucs
      </label>
      <small>
        Requires the local engine and separation install. Useful for full bands.
        CPU processing can take several minutes.
      </small>
    </>
  );
}
export function Tempo({
  p,
  t,
  bar,
  apply,
  close,
}: {
  p: Project;
  t: number;
  bar: number;
  apply: (m: MapInfo) => void;
  close: () => void;
}) {
  const [m, set] = useState(p.map),
    [idx, choose] = useState(Math.max(2, bar)),
    [cb, tempo] = useState(m.bpm),
    [cm, meter] = useState(m.meter);
  const taps = useRef<number[]>([]);
  function tap() {
    const a = taps.current,
      now = performance.now();
    if (now - a.at(-1)! > 2400) a.length = 0;
    a.push(now);
    if (a.length > 8) a.shift();
    if (a.length > 1)
      set({
        ...m,
        bpm: clamp(
          Math.round((60000 * (a.length - 1)) / (now - a[0])),
          20,
          400,
        ),
      });
  }
  const options = meters.map((v) => <option key={v}>{v}</option>);
  return (
    <Modal title="Tempo & meter" close={close}>
      <div className="row wrap">
        <label>
          BPM
          <input
            type="number"
            min="20"
            max="400"
            step=".1"
            value={m.bpm}
            onChange={(e) => set({ ...m, bpm: +e.target.value })}
          />
        </label>
        <button className="outline" onClick={tap}>
          Tap tempo
        </button>
        <button onClick={() => set({ ...m, bpm: m.bpm / 2 })}>½×</button>
        <button onClick={() => set({ ...m, bpm: m.bpm * 2 })}>2×</button>
        <select
          aria-label="Time signature"
          value={m.meter}
          onChange={(e) => set({ ...m, meter: e.target.value })}
        >
          {options}
        </select>
      </div>
      <div className="row wrap">
        <label>
          First downbeat (s)
          <input
            type="number"
            step=".001"
            value={m.first}
            onChange={(e) => set({ ...m, first: +e.target.value })}
          />
        </label>
        <button
          className="outline"
          onClick={() => set({ ...m, first: +t.toFixed(3) })}
        >
          Use playhead
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={m.locked}
          onChange={(e) => set({ ...m, locked: e.target.checked })}
        />{" "}
        Lock tempo and keep meter changes
      </label>
      <h3>Changes by measure</h3>
      <div className="row wrap">
        <label>
          Bar
          <input
            type="number"
            min="2"
            value={idx}
            onChange={(e) => choose(Math.floor(+e.target.value))}
          />
        </label>
        <label>
          BPM
          <input
            type="number"
            value={cb}
            onChange={(e) => tempo(+e.target.value)}
          />
        </label>
        <select value={cm} onChange={(e) => meter(e.target.value)}>
          {options}
        </select>
        <button
          className="outline"
          disabled={idx < 2 || cb < 20 || cb > 400}
          onClick={() =>
            set({
              ...m,
              changes: [
                ...m.changes.filter((c) => c.bar !== idx),
                { bar: idx, bpm: cb, meter: cm },
              ].sort((a, b) => a.bar - b.bar),
            })
          }
        >
          <Plus />
          Set
        </button>
      </div>
      {m.changes.map((c) => (
        <div key={c.bar} className="row">
          Bar {c.bar} · {c.bpm} BPM · {c.meter}
          <button
            title="Remove change"
            onClick={() =>
              set({ ...m, changes: m.changes.filter((a) => a !== c) })
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <small>
        {m.feel} · Notes will be remapped to {grids[m.grid]}. Original recorded
        times are preserved.
      </small>
      <button
        className="primary"
        disabled={
          m.bpm < 20 || m.bpm > 400 || m.first < 0 || m.first >= p.duration
        }
        onClick={() => {
          apply(m);
          close();
        }}
      >
        Apply & requantize
      </button>
    </Modal>
  );
}
export function VideoZones({
  m,
  p,
  t,
  apply,
  close,
}: {
  m: Media;
  p: Project;
  t: number;
  apply: (hits: Hit[], zones: Project["zones"]) => void;
  close: () => void;
}) {
  const [url] = useState(() => URL.createObjectURL(m.file)),
    [zones, set] = useState(p.zones),
    [k, key] = useState(p.kit.pads[0]),
    [r, radius] = useState(0.055),
    [status, msg] = useState(""),
    [busy, spin] = useState(false);
  const controller = useRef(new AbortController());
  useEffect(
    () => () => {
      controller.current.abort();
      URL.revokeObjectURL(url);
    },
    [url],
  );
  return (
    <Modal title="Video strike zones" close={close} wide>
      <small>
        Pick a pad, then click its location. Mark at least two pads from the
        same family, such as high and floor tom. Use a stationary camera.
      </small>
      <div
        className="zones"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          set([
            ...zones.filter((z) => z.k !== k),
            {
              k,
              r,
              x: (e.clientX - rect.left) / rect.width,
              y: (e.clientY - rect.top) / rect.height,
            },
          ]);
        }}
      >
        <video
          muted
          playsInline
          src={url}
          onLoadedMetadata={(e) => (e.currentTarget.currentTime = t)}
        />
        {zones.map((z) => (
          <b
            key={z.k}
            style={{
              left: z.x * 100 + "%",
              top: z.y * 100 + "%",
              width: z.r * 200 + "%",
            }}
          >
            {ins(z.k)[2]}
          </b>
        ))}
      </div>
      <div className="row wrap">
        <select value={k} onChange={(e) => key(+e.target.value)}>
          {p.kit.pads.map((n) => (
            <option value={n} key={n}>
              {ins(n)[1]}
            </option>
          ))}
        </select>
        Radius
        <input
          aria-label="Zone radius"
          type="range"
          min=".02"
          max=".14"
          step=".005"
          value={r}
          onChange={(e) => radius(+e.target.value)}
        />
        <button onClick={() => set([])}>Clear</button>
      </div>
      <small>
        {status ||
          "Motion near detected hits can help relabel similar instruments. Use Review to check the changes."}
      </small>
      <button
        className="primary"
        disabled={busy || zones.length < 2}
        onClick={async () => {
          spin(true);
          try {
            const hits = await vision(
              m.file,
              p.hits,
              zones,
              (n) => msg("Analyzing " + Math.round(n * 100) + "%"),
              controller.current.signal,
            );
            apply(hits, zones);
            close();
          } catch (e) {
            msg(String(e));
          } finally {
            spin(false);
          }
        }}
      >
        Analyze video strike zones
      </button>
    </Modal>
  );
}
export function Export({
  p,
  m,
  close,
  print,
}: {
  p: Project;
  m: Media;
  close: () => void;
  print: () => void;
}) {
  const name = safeName(p.title),
    [note, set] = useState(""),
    [wait, spin] = useState(false);
  const formats: [string, string, () => unknown][] = [
    [
      "Guitar Pro 7",
      ".gp",
      async () => save(name + ".gp", (await import("./guitar")).guitar(p)),
    ],
    ["MIDI", ".mid", () => save(name + ".mid", midi(p), "audio/midi")],
    [
      "MusicXML",
      ".musicxml",
      () =>
        save(
          name + ".musicxml",
          xml(p),
          "application/vnd.recordare.musicxml+xml",
        ),
    ],
    ["Sheet music", "Print / PDF", print],
    [
      "Transcription data",
      ".json",
      () =>
        save(
          name + ".json",
          JSON.stringify(
            { ...p, hits: positions(p), cover: undefined },
            null,
            2,
          ),
          "application/json",
        ),
    ],
    ["Project backup", ".drumscribe.zip", () => backup(p)],
  ];
  if (m.drums)
    formats.push(
      ["Isolated drums", ".wav", () => save(name + "-drums.wav", m.drums!)],
      ["Without drums", ".wav", () => save(name + "-backing.wav", m.backing!)],
    );
  return (
    <Modal title="Export transcription" close={close}>
      <small>
        {p.title} · {stamp(p.duration)} · {p.hits.length} hits
      </small>
      <div className="formats">
        {formats.map(([label, ext, fn], i) => (
          <button
            key={ext + label}
            disabled={wait}
            className={i === 0 ? "chosen" : ""}
            onClick={async () => {
              spin(true);
              try {
                await fn();
                set(
                  i === 0
                    ? "Validated GP7 content. In Guitar Pro 7, use File → Open."
                    : "Export prepared.",
                );
              } catch (e) {
                set(String(e));
              } finally {
                spin(false);
              }
            }}
          >
            <Download />
            {label}
            <span className="spacer" />
            <small>{ext}</small>
          </button>
        ))}
      </div>
      <small>
        {note ||
          "Backups include the original recording. Stem downloads appear after separation."}
      </small>
    </Modal>
  );
}
