import { type Bar, type Hit, type MapInfo, clamp } from "./model";
export const grids: Record<number, string> = {
  1: "1/4",
  2: "1/8",
  3: "1/8 T",
  4: "1/16",
  5: "5:4",
  6: "1/16 T",
  7: "7:4",
  8: "1/32",
  12: "1/32 T",
  16: "1/64",
};
export const meters = [
  "4/4",
  "3/4",
  "2/4",
  "5/4",
  "6/8",
  "7/8",
  "9/8",
  "11/8",
  "12/8",
  "13/8",
  "15/8",
];
const mod = (v: number, b: number) => ((v % b) + b) % b;
const weight = (h: Hit) => ([36, 38].includes(h.k) ? 1.7 : 0.63);
function period(hits: Hit[], prior = 0) {
  const bins = new Float64Array(450);
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    for (let j = i + 1; j < hits.length; j++) {
      const b = hits[j],
        delta = Math.round((b.t - h.t) * 100);
      if (delta >= bins.length) break;
      if (delta > 9)
        bins[delta] += weight(h) * weight(b) * (b.k === h.k ? 1.25 : 1);
    }
  }
  function nearby(at: number) {
    let value = 0;
    for (let d = -5; d <= 5; d++)
      value +=
        (bins[Math.round(at) + d] || 0) *
        Math.exp(-(((Math.round(at) + d - at) / 2.6) ** 2));
    return value;
  }
  let best = prior || 120,
    peak = 0;
  for (let i = 50; i < 225; i += 0.25) {
    if (prior && Math.abs(i - prior) > prior * 0.32) continue;
    const t = 6000 / i;
    const s =
      (nearby(t) +
        0.91 * nearby(2 * t) +
        0.6 * nearby(3 * t) +
        0.89 * nearby(4 * t) +
        0.2 * nearby(t / 2)) *
      Math.exp(-0.26 * Math.log2(i / (prior || 112)) ** 2);
    if (s > peak) {
      peak = s;
      best = i;
    }
  }
  return Math.abs(best - Math.round(best)) <= 0.25 ? Math.round(best) : best;
}
export function estimate(hits: Hit[], duration: number): MapInfo {
  const firstHits = hits.filter((h) => h.t < (hits[0]?.t ?? 0) + 28);
  const bpm = period(firstHits),
    beat = 60 / bpm;
  let first = hits[0]?.t || 0,
    top = -1;
  const origin = first;
  for (let i = -4; i < Math.round(beat * 100); i++) {
    let s = 0;
    const at = origin + i / 100;
    for (const h of firstHits) {
      const d = Math.abs(mod(h.t - at + beat / 2, beat) - beat / 2);
      if (d < 0.09) s += (1 - d / 0.09) * weight(h);
    }
    if (s > top) {
      first = at;
      top = s;
    }
  }
  if (first > origin + beat * 0.62) first -= beat;
  first = Math.max(0, first);
  const acc = (at: number, step: number, hh: Hit[]) => {
    let total = 0,
      count = 0;
    for (
      let t = at;
      t < Math.min(duration, (hh.at(-1)?.t ?? 0) + 0.06);
      t += step
    ) {
      count++;
      for (const h of hh)
        if (Math.abs(h.t - t) < 0.068)
          total += h.k === 36 ? 2 : h.k === 49 ? 1.25 : h.k === 38 ? -0.6 : 0.1;
    }
    return total / Math.max(1, count);
  };
  let meter = "4/4",
    score = -99,
    down = first;
  for (const m of ["4/4", "3/4", "5/4", "7/8", "9/8"]) {
    let [n, d] = m.split("/").map(Number),
      step = (n * beat * 4) / d;
    for (let phase = 0; phase < Math.min(n, 4); phase++) {
      const at = first + (phase * beat * 4) / d;
      const s =
        acc(at, step, firstHits) + (m === "4/4" ? 0.67 : 0) - phase * 0.17;
      if (s > score) {
        score = s;
        meter = m;
        down = at;
      }
    }
  }
  if (
    down > origin + 0.1 &&
    origin < beat * 0.25 &&
    down - origin < beat * 2.5 &&
    meter === "4/4"
  )
    down = first;
  let tern = 0,
    even = 0;
  for (const h of firstHits) {
    const f = mod((h.t - first) / beat, 1);
    if ([1 / 3, 2 / 3].some((n) => Math.abs(f - n) < 0.055)) tern++;
    if ([0.25, 0.5, 0.75].some((n) => Math.abs(f - n) < 0.055)) even++;
  }
  const swing = tern >= 4 && tern > even * 1.25;
  const m: MapInfo = {
    bpm,
    meter,
    grid: swing ? 6 : 4,
    first: down,
    locked: false,
    changes: [],
    feel: swing ? "Triplet / swing candidate" : "Straight estimate",
  };
  const [n, d] = meter.split("/").map(Number);
  let start = down,
    b = bpm;
  for (let bar = 1; start < duration; bar += 4) {
    const width = ((((n * 4) / d) * 60) / b) * 4;
    const window = hits.filter((h) => h.t >= start && h.t < start + width);
    if (bar > 1 && window.length >= 12 && duration - start >= width * 0.7) {
      const local = period(window, b);
      if (Math.abs(local - b) >= Math.max(2.5, b * 0.023)) {
        b = local;
        m.changes.push({ bar, bpm: b, meter });
      }
    }
    start += ((((n * 4) / d) * 60) / b) * 4;
  }
  return m;
}
export function bars(map: MapInfo, duration: number) {
  let { bpm, meter } = map,
    start = map.first,
    bar = 1;
  const bs: Bar[] = [];
  // Keep anacrusis events in a leading bar ending exactly at the chosen downbeat.
  const push = (offset: number, index: number, partial?: number) => {
    const [n, d] = meter.split("/").map(Number);
    const beats = partial ?? (n * 4) / d;
    let grid = map.grid;
    // Keep whole tuplet groups when a pickup ends on a sixteenth or eighth.
    while (!Number.isInteger(beats * grid) && grid < 64) grid *= 2;
    const unit = 60 / bpm / grid,
      cells = Math.round(beats * grid);
    bs.push({
      bar: index,
      bpm,
      meter,
      start: offset,
      end: offset + unit * cells,
      unit,
      cells,
      n: partial ? Math.round(partial * 4) : n,
      d: partial ? 16 : d,
      grid,
    });
  };
  if (start > 0.095) {
    const beats = Math.ceil(((start * bpm) / 60) * 4) / 4;
    push(start - (beats * 60) / bpm, 0, beats);
  }
  do {
    const c = map.changes.find((x) => x.bar === bar);
    if (c) {
      if (!map.locked) bpm = c.bpm;
      meter = c.meter;
    }
    push(start, bar);
    start = bs.at(-1)!.end;
    bar++;
  } while (start < duration - 0.04);
  return bs;
}
export function locate(b: Bar[], t: number) {
  let l = 0,
    r = b.length - 1;
  while (l < r) {
    const m = (l + r) >> 1;
    if (b[m].end <= t) l = m + 1;
    else r = m;
  }
  return l;
}
export function snap(bs: Bar[], t: number) {
  let index = locate(bs, t),
    bar = bs[index],
    cell = Math.max(0, Math.round((t - bar.start) / bar.unit));
  if (cell >= bar.cells && index < bs.length - 1) {
    bar = bs[++index];
    cell = 0;
  }
  cell = clamp(cell, 0, bar.cells - 1);
  return { index, cell, time: Math.max(0, bar.start + bar.unit * cell) };
}
export type Chord = {
  cell: number;
  len: number;
  den: number;
  num: number;
  inTime: number;
  notes: Hit[];
  grace: Hit[];
};
export function arrange(bs: Bar[], hits: Hit[]) {
  const placed = bs.map(() => new Map<number, Hit[]>());
  for (const h of hits) {
    const { index, cell } = snap(bs, h.t);
    const a = placed[index].get(cell) ?? [];
    a.push(h);
    placed[index].set(cell, a);
  }
  return bs.map((b, i) =>
    [0, 1].map((voice) => {
      const events = new Map<number, Hit[]>(),
        out: Chord[] = [];
      for (const [cell, hs] of placed[i]) {
        const notes = hs.filter(
          (h) => Number(h.k === 36 || h.k === 44) === voice,
        );
        if (notes.length) events.set(cell, notes);
      }
      let group = b.grid;
      while (group % 2 === 0) group /= 2;
      const inTime = group === 1 ? 1 : group === 3 ? 2 : 4;
      for (let cell = 0; cell < b.cells;) {
        const strokes = (events.get(cell) || [])
          .slice()
          .sort((x, y) => x.t - y.t);
        // Preserve repeated strokes squeezed into one grid cell as grace notes.
        const grace = strokes.filter((h, i) =>
          strokes.some((later, j) => j > i && later.k === h.k),
        );
        const notes = strokes.filter((h) => !grace.includes(h));
        const max = Math.min(
          b.cells - cell,
          b.grid - (cell % b.grid),
          ...notes.map((h) => h.len || b.grid),
        );
        let len = 1;
        while (
          len * 2 <= max &&
          cell % (len * 2) === 0 &&
          ![...events.keys()].some((k) => k > cell && k < cell + len * 2) &&
          group === 1
        )
          len *= 2;
        out.push({
          cell,
          len,
          den: (4 * b.grid * inTime) / group / len,
          num: group,
          inTime,
          notes,
          grace,
        });
        cell += len;
      }
      return out;
    }),
  );
}
