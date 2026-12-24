import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Stave,
  StaveNote,
  GraceNote,
  GraceNoteGroup,
  Renderer,
  Voice,
  Beam,
  Formatter,
  Tuplet,
  Parenthesis,
  Articulation,
  Modifier,
  Annotation,
} from "vexflow/bravura";
import { type Hit, type Bar, ins, family, clamp } from "./model";
import { type Chord, arrange, locate, snap } from "./rhythm";
type Props = {
  bs: Bar[];
  hits: Hit[];
  t: number;
  selected: string[];
  pick: (h: Hit, more: boolean) => void;
  seek: (t: number) => void;
  add: (k: number, t: number) => void;
  follow: boolean;
};
type Spot = { x: number; y: number; h: Hit };
const BarStaff = memo(function BarStaff({
  b,
  chords,
  show,
  tempo,
  t,
  selected,
  pick,
  seek,
}: {
  b: Bar;
  chords: Chord[][];
  show: boolean;
  tempo: boolean;
  t: number;
  selected: string[];
  pick: Props["pick"];
  seek: Props["seek"];
}) {
  const mount = useRef<HTMLDivElement>(null);
  const [marks, mark] = useState<{ spots: Spot[]; coords: number[][] }>({
    spots: [],
    coords: [],
  });
  const [bad, fail] = useState(false);
  const width = Math.max(
      390,
      Math.max(...chords.map((v) => v.length)) * 28 + 90,
    ),
    height = 185;
  useEffect(() => {
    const div = mount.current!;
    div.replaceChildren();
    fail(false);
    try {
      const renderer = new Renderer(div, Renderer.Backends.SVG);
      renderer.resize(width, height);
      const svg = div.querySelector("svg")!;
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
      const ctx = renderer.getContext();
      ctx.setFillStyle("#161b22");
      ctx.setStrokeStyle("#1c2026");
      const stave = new Stave(0, 46, width - 1);
      if (show) stave.addClef("percussion").addTimeSignature(b.n + "/" + b.d);
      stave.setContext(ctx).draw();
      const beams: Beam[] = [],
        tuplets: Tuplet[] = [],
        plot: { n: StaveNote; c: Chord }[] = [];
      const voices = chords.map((line, v) => {
        const voice = new Voice({ numBeats: b.n, beatValue: b.d }).setStrict(
          false,
        );
        const notes = line.map((c) => {
          const keys = c.notes.length
            ? c.notes.map(
                (h) =>
                  ins(h.k)[4] +
                  (h.k === 46
                    ? "/X3"
                    : family(h.k) >= 3 || h.k === 37
                      ? "/X2"
                      : ""),
              )
            : [v ? "d/4" : "b/4"];
          const n = new StaveNote({
            keys,
            duration: String(c.den) + (c.notes.length ? "" : "r"),
            stemDirection: v ? -1 : 1,
            clef: "treble",
          });
          if (c.grace.length) {
            const graces = c.grace.map(
              (h) =>
                new GraceNote({
                  keys: [ins(h.k)[4]],
                  duration: "16",
                  slash: true,
                }),
            );
            n.addModifier(new GraceNoteGroup(graces, false));
          }
          if (c.notes.some((h) => h.ghost)) Parenthesis.buildAndAttach([n]);
          if (c.notes.some((h) => h.accent))
            n.addModifier(
              new Articulation("a>").setPosition(Modifier.Position.ABOVE),
            );
          if (c.notes.some((h) => h.k === 46))
            n.addModifier(new Annotation("○").setFont("Arial", 10));
          if (c.notes.some((h) => h.k === 42) && c.cell === 0)
            n.addModifier(new Annotation("+").setFont("Arial", 9));
          plot.push({ n, c });
          return n;
        });
        for (let j = 0; j < notes.length;) {
          const c = line[j],
            end =
              c.num > 1
                ? j + c.num
                : line.findIndex(
                    (n, i) =>
                      i > j &&
                      Math.floor(n.cell / b.grid) > Math.floor(c.cell / b.grid),
                  );
          const next = end < 0 ? notes.length : end;
          const group = notes.slice(j, next);
          if (c.num > 1 && group.length === c.num)
            tuplets.push(
              new Tuplet(group, {
                numNotes: c.num,
                notesOccupied: c.inTime,
                location: v ? -1 : 1,
              }),
            );
          if (
            group.length > 1 &&
            group.every((n) => n.getTicks().value() <= 2048) &&
            group.some((n) => !n.isRest())
          )
            beams.push(new Beam(group));
          j = next;
        }
        voice.addTickables(notes);
        return voice;
      });
      new Formatter()
        .joinVoices(voices)
        .format(voices, width - (show ? 98 : 38));
      voices.forEach((v) => v.draw(ctx, stave));
      beams.forEach((n) => n.setContext(ctx).draw());
      tuplets.forEach((n) => n.setContext(ctx).draw());
      const spots: Spot[] = [],
        xy = new Map<number, number>();
      for (const { c, n } of plot) {
        const x = n.getAbsoluteX() + 5;
        xy.set(c.cell, x);
        c.grace.forEach((h, i) =>
          spots.push({
            h,
            x: x - 12 * (c.grace.length - i),
            y: n.getYs()[0] ?? 90,
          }),
        );
        c.notes.forEach((h, i) => spots.push({ h, x, y: n.getYs()[i] ?? 90 }));
      }
      xy.set(b.cells, width);
      mark({ spots, coords: [...xy.entries()].sort((a, b) => a[0] - b[0]) });
    } catch (e) {
      console.warn("Notation fallback", e);
      fail(true);
    }
  }, [b, chords, show, width]);
  const cell = clamp((t - b.start) / b.unit, 0, b.cells);
  const points = marks.coords,
    ix = Math.max(
      0,
      points.findLastIndex((a) => a[0] <= cell),
    );
  const [l, x] = points[ix] || [0, 0],
    [r, y] = points[ix + 1] || [b.cells, width];
  const cursor = x + ((y - x) * (cell - l)) / (r - l || 1);
  const dyn = Math.max(
    0,
    ...chords.flat().flatMap((c) => c.notes.map((h) => h.v)),
  );
  return (
    <div
      className={"staff " + (t >= 0 ? "current" : "")}
      style={{ flexBasis: width / 4 + "%" }}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect(),
          pos = (width * (e.clientX - rect.left)) / rect.width;
        const nearest = points.reduce(
          (a, v) => (Math.abs(v[1] - pos) < Math.abs(a[1] - pos) ? v : a),
          [0, 0],
        );
        seek(Math.max(0, b.start + nearest[0] * b.unit));
      }}
    >
      <div ref={mount} className="notes" />
      <span className="barInfo">
        {b.bar || "P"}
        {tempo && <strong>♩ = {b.bpm}</strong>}
      </span>
      {dyn > 0 && (
        <i className="dynamic">
          {
            ["ppp", "pp", "p", "mp", "mf", "f", "ff", "fff"][
              Math.floor(dyn / 16)
            ]
          }
        </i>
      )}
      {t >= 0 && (
        <i className="cursor" style={{ left: (cursor / width) * 100 + "%" }} />
      )}
      {bad ? (
        <div className="fallback">
          {chords
            .flat()
            .flatMap((c) => c.notes)
            .map((h) => (
              <button
                key={h.id}
                onClick={(e) => {
                  e.stopPropagation();
                  pick(h, e.shiftKey);
                }}
              >
                {ins(h.k)[2]}
              </button>
            ))}
        </div>
      ) : (
        marks.spots.map(({ x, y, h }) => (
          <button
            key={h.id}
            className={
              "noteDot " +
              (selected.includes(h.id)
                ? "picked"
                : h.conf < 0.6
                  ? "uncertain"
                  : "")
            }
            style={{
              left: (x / width) * 100 + "%",
              top: (y / height) * 100 + "%",
            }}
            title={
              ins(h.k)[1] +
              " · " +
              Math.round(h.conf * 100) +
              "% · " +
              h.t.toFixed(3) +
              " s"
            }
            onClick={(e) => {
              e.stopPropagation();
              pick(h, e.shiftKey || e.ctrlKey);
            }}
          />
        ))
      )}
    </div>
  );
});
export function Score(props: Props) {
  const { bs, hits, t, selected, pick, seek, follow } = props;
  const [columns, changeColumns] = useState(3);
  useEffect(() => {
    const resize = () =>
      changeColumns(
        window.matchMedia("print").matches
          ? 2
          : innerWidth >= 1500
            ? 4
            : innerWidth <= 610
              ? 1
              : innerWidth <= 1100
                ? 2
                : 3,
      );
    resize();
    window.addEventListener("resize", resize);
    const printing = () => changeColumns(2);
    window.addEventListener("beforeprint", printing);
    window.addEventListener("afterprint", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("beforeprint", printing);
      window.removeEventListener("afterprint", resize);
    };
  }, []);
  const data = useMemo(() => arrange(bs, hits), [bs, hits]),
    current = locate(bs, t),
    container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = container.current,
      el = box?.children[current] as HTMLElement;
    if (
      el &&
      box &&
      (el.offsetTop < box.scrollTop ||
        el.offsetTop + el.clientHeight > box.scrollTop + box.clientHeight)
    )
      box.scrollTo({ top: el.offsetTop, behavior: "smooth" });
  }, [current, follow]);
  return (
    <div className="paper" ref={container}>
      {bs.map((b, i) => (
        <BarStaff
          key={i}
          b={b}
          chords={data[i]}
          t={i === current ? t : -1}
          show={
            i % columns === 0 || bs[i - 1]?.n !== b.n || bs[i - 1]?.d !== b.d
          }
          tempo={!i || bs[i - 1].bpm !== b.bpm}
          selected={selected}
          pick={pick}
          seek={seek}
        />
      ))}
    </div>
  );
}
export function Roll({
  bs,
  hits,
  t,
  selected,
  pick,
  seek,
  add,
  follow,
  keys,
  move,
}: Props & {
  keys: number[];
  move: (ids: string[], k: number, t: number) => void;
}) {
  const i = locate(bs, t),
    [j, choose] = useState(i);
  useEffect(() => {
    choose(i);
  }, [i, follow]);
  const index = Math.min(j, bs.length - 1),
    b = bs[index],
    notes = hits.filter((h) => snap(bs, h.t).index === index);
  const at = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(
      0,
      b.start +
        clamp(
          Math.floor(((e.clientX - r.left) / r.width) * b.cells),
          0,
          b.cells - 1,
        ) *
          b.unit,
    );
  };
  return (
    <div className="roll">
      <div className="row">
        <button
          disabled={!index}
          onClick={() => {
            choose(index - 1);
            seek(bs[index - 1].start);
          }}
        >
          ‹
        </button>
        Bar {b.bar}
        <button
          disabled={index >= bs.length - 1}
          onClick={() => {
            choose(index + 1);
            seek(bs[index + 1].start);
          }}
        >
          ›
        </button>
        <small>
          Click to add · Drag to move · Shift-click to select several
        </small>
      </div>
      <div style={{ minWidth: Math.max(620, b.cells * 24 + 120) }}>
        {keys.map((k) => (
          <div className="lane" key={k}>
            <span>{ins(k)[1]}</span>
            <div
              style={{ backgroundSize: 100 / b.cells + "% 100%" }}
              onClick={(e) => add(k, at(e))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain");
                move([id], k, at(e));
              }}
            >
              {i === index && (
                <i
                  style={{
                    left: ((t - b.start) / (b.end - b.start)) * 100 + "%",
                  }}
                />
              )}
              {notes
                .filter((h) => h.k === k)
                .map((h) => (
                  <button
                    key={h.id}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", h.id)
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      pick(h, e.shiftKey || e.ctrlKey);
                    }}
                    className={selected.includes(h.id) ? "picked" : ""}
                    style={{
                      left: (snap(bs, h.t).cell / b.cells) * 100 + "%",
                      width:
                        (Math.min(h.len || 1, b.cells - snap(bs, h.t).cell) /
                          b.cells) *
                          100 +
                        "%",
                      background: h.conf < 0.6 ? "#f6ae62" : "var(--green)",
                      opacity: 0.52 + h.v / 265,
                    }}
                    title={ins(k)[1] + " · " + h.v}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
