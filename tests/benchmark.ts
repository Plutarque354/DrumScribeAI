// Read local, authorized reference annotations. Never use them as inputs to the transcriber.
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { analyze } from "../src/recognize";
import { bars, estimate } from "../src/rhythm";
import { family, standard } from "../src/model";
type Event = { t: number; k: number };
type Row = { t: number; label: string };
function groups(a: Event[]) {
  const merged: { t: number; f: Set<number> }[] = [];
  for (const e of a) {
    let g = merged.at(-1);
    if (!g || e.t - g.t > 0.03) {
      g = { t: e.t, f: new Set() };
      merged.push(g);
    }
    g.f.add(family(e.k));
  }
  return merged.map((g) => ({ t: g.t, label: [...g.f].sort().join("+") }));
}
const counts = new Map<
  string,
  { tp: number; pred: number; ref: number; error: number }
>();
function result(key: string, p: Row[], r: Row[], tol = 0.05) {
  const acc = counts.get(key) || { tp: 0, pred: 0, ref: 0, error: 0 };
  const used = new Set<number>();
  let i = 0;
  for (const e of p) {
    while (i < r.length && r[i].t < e.t - tol) i++;
    let match = -1,
      dist = Infinity;
    for (let j = i; j < r.length && r[j].t <= e.t + tol; j++) {
      if (
        !used.has(j) &&
        e.label === r[j].label &&
        Math.abs(e.t - r[j].t) < dist
      ) {
        dist = Math.abs(e.t - r[j].t);
        match = j;
      }
    }
    if (match >= 0) {
      used.add(match);
      acc.tp++;
      acc.error += dist * 1000;
    }
  }
  acc.pred += p.length;
  acc.ref += r.length;
  counts.set(key, acc);
}
const dir = process.argv[2];
const mode = process.argv[3] || "adtof";
if (!dir || !["fast", "adtof", "oaf", "maximum"].includes(mode))
  throw Error(
    "Pass a reference directory and optionally fast, adtof, oaf or maximum",
  );
const refs = readdirSync(dir)
  .filter((x) => x.endsWith(".json"))
  .sort();
let bpmOK = 0,
  tempoCount = 0;
for (const f of refs) {
  const path = resolve(dir, f);
  const ref = JSON.parse(readFileSync(path, "utf8")) as {
    audio: string;
    hits: Event[];
    bpm?: number;
    downbeats?: number[];
  };
  const raw = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      resolve(dirname(path), ref.audio),
      "-ac",
      "1",
      "-ar",
      "44100",
      "-f",
      "f32le",
      "-",
    ],
    { maxBuffer: 512 * 1024 * 1024 },
  );
  const audio = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const pred = await analyze(
    audio,
    mode === "fast" ? "Fast" : mode === "maximum" ? "Maximum" : "High",
    mode === "oaf" ? "oaf" : "adtof",
    standard,
    async (id) => readFileSync("public/" + id + ".onnx"),
    () => {},
  );
  const reference = ref.hits.sort((a, b) => a.t - b.t);
  const rows = (a: Event[]) =>
    a.map((e) => ({ t: e.t, label: String(family(e.k)) }));
  const p = rows(pred),
    r = rows(reference);
  result("family + onset", p, r);
  ["kick", "snare", "toms", "hat", "cymbals", "aux"].forEach((label, i) =>
    result(
      label,
      p.filter((e) => +e.label === i),
      r.filter((e) => +e.label === i),
    ),
  );
  const g1 = groups(pred),
    g2 = groups(reference);
  const times = (r: Row[]) => r.map((e) => ({ t: e.t, label: "" }));
  result("distinct onsets", times(g1), times(g2));
  result(
    "simultaneous sets",
    g1.filter((x) => x.label.includes("+")),
    g2.filter((x) => x.label.includes("+")),
  );
  const map = estimate(pred, audio.length / 44100);
  if (ref.bpm) {
    tempoCount++;
    if (Math.abs(map.bpm / ref.bpm - 1) <= 0.04) bpmOK++;
  }
  if (ref.downbeats)
    result(
      "downbeats",
      bars(map, audio.length / 44100)
        .filter((b) => b.bar > 0)
        .map((b) => ({ t: b.start, label: "" })),
      ref.downbeats.map((t) => ({ t, label: "" })),
      0.07,
    );
}
console.log(
  mode,
  refs.length,
  "recordings, BPM within 4%",
  bpmOK,
  "of",
  tempoCount,
);
const percent = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(2) : "—";
console.table(
  [...counts].map(([metric, { pred, ref, tp, error }]) => ({
    metric,
    pred,
    ref,
    tp,
    precision: percent(tp, pred),
    recall: percent(tp, ref),
    f1: percent(2 * tp, pred + ref),
    mae_ms: tp ? (error / tp).toFixed(2) : "—",
  })),
);
