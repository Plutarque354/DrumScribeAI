import * as ort from "onnxruntime-web/wasm";
import {
  type Hit,
  type Kit,
  type Model,
  type Mode,
  type Progress,
  clamp,
  uid,
  family,
} from "./model";
export const SR = 44100;
const net = {
  adtof: [36, 38, 48, 42, 49],
  oaf: [36, 38, 48, 42, 51, 53, 49, 75],
};
function event(
  t: number,
  k: number,
  v: number,
  conf: number,
  source: string,
): Hit {
  return {
    id: uid(),
    raw: t,
    t,
    k,
    original: k,
    v,
    conf,
    source,
    ghost: k === 38 && v < 43,
    accent: v > 110,
  };
}
export function normalize(a: Float32Array) {
  let p = 0;
  for (const x of a) p = Math.max(p, Math.abs(x));
  if (p > 0.0005) for (let i = 0; i < a.length; i++) a[i] *= 0.96 / p;
  return a;
}
function velocity(a: Float32Array, i: number, p: number) {
  let peak = 0;
  for (let j = Math.max(i - 132, 0); j < i + 1550 && j < a.length; j++)
    peak = Math.max(peak, Math.abs(a[j]));
  return clamp(Math.round(12 + 84 * Math.sqrt(peak) + 28 * p), 1, 127);
}
export function fast(a: Float32Array) {
  let lo = 0,
    mid = 0,
    prev = [0, 0, 0],
    avg = [0, 0, 0],
    last = [-10, -10, -10],
    hits: Hit[] = [];
  for (let i = 0; i < a.length; i += 441) {
    let b = [0, 0, 0];
    for (let j = i; j < Math.min(a.length, i + 441); j++) {
      let x = a[j];
      lo += 0.023 * (x - lo);
      mid += 0.27 * (x - mid);
      b[0] += lo ** 2;
      b[1] += (mid - lo) ** 2;
      b[2] += (x - mid) ** 2;
    }
    b.forEach((v, c) => {
      let e = Math.sqrt(v / 441),
        f = e - prev[c],
        t = i / SR;
      if (
        f > Math.max([0.025, 0.035, 0.01][c], avg[c] * 1.5) &&
        t - last[c] > 0.062
      ) {
        hits.push(
          event(
            t,
            [36, 38, 42][c],
            velocity(a, i, 0.4),
            clamp(0.25 + f, 0.25, 0.64),
            "spectral",
          ),
        );
        last[c] = t;
      }
      avg[c] = avg[c] * 0.87 + e * 0.13;
      prev[c] = e;
    });
  }
  return hits;
}
export function pick(
  output: Float32Array,
  vel: Float32Array | undefined,
  id: Model,
  a: Float32Array,
  offset: number,
  start: number,
  end: number,
) {
  const keys = net[id],
    w = keys.length,
    events: Hit[] = [],
    last = keys.map(() => -100);
  for (let i = 0; i < output.length / w; i++) {
    const t = i * 0.01 + offset;
    if (t < start - 1e-6 || t >= end - 1e-6) continue;
    keys.forEach((k, c) => {
      const p = output[i * w + c],
        threshold = id === "adtof" ? [0.22, 0.24, 0.32, 0.22, 0.3][c] : 0.5;
      if (p < threshold || i - last[c] < 3) return;
      let sum = 0,
        count = 0;
      for (
        let j = Math.max(0, i - 10);
        j <= Math.min(i + 1, output.length / w - 1);
        j++
      ) {
        sum += output[j * w + c];
        count++;
      }
      if (id === "adtof" && p < sum / count + threshold) return;
      for (
        let j = Math.max(0, i - 2);
        j <= Math.min(i + 1, output.length / w - 1);
        j++
      )
        if (output[j * w + c] > p) return;
      last[c] = i;
      const v = vel
        ? clamp(Math.round(vel[i * w + c] * 127), 1, 127)
        : velocity(a, Math.round(t * SR), p);
      events.push(event(t, k, v, p, id));
    });
  }
  return events;
}
export async function neural(
  a: Float32Array,
  id: Model,
  data: Uint8Array,
  maximum: boolean,
  progress: (p: number) => void,
) {
  ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(data, {
    executionProviders: ["wasm"],
  });
  let hits: Hit[] = [];
  const size = (maximum ? 8 : 18) * SR,
    ctx = maximum ? 2 * SR : 44100;
  try {
    for (let pos = 0; pos < a.length; pos += size) {
      const from = Math.max(0, pos - ctx),
        to = Math.min(a.length, pos + size + ctx),
        part = new Float32Array(Math.max(SR, to - from));
      part.set(a.subarray(from, to));
      const out = await s.run({
        waveform: new ort.Tensor("float32", part, [1, part.length]),
      });
      hits.push(
        ...pick(
          (out.activations || out.onset_probs).data as Float32Array,
          out.velocity?.data as Float32Array | undefined,
          id,
          a,
          from / SR,
          pos / SR,
          Math.min(pos + size, a.length) / SR,
        ),
      );
      progress(Math.min(1, (pos + size) / a.length));
    }
  } finally {
    await s.release();
  }
  return hits;
}
export function combine(primary: Hit[], extra: Hit[]) {
  const used = new Set<string>();
  let i = 0;
  for (const h of primary) {
    while (i < extra.length && extra[i].t < h.t - 0.04) i++;
    let best: Hit | undefined;
    for (let j = i; j < extra.length && extra[j].t < h.t + 0.04; j++) {
      const b = extra[j];
      if (
        family(b.k) === family(h.k) &&
        !used.has(b.id) &&
        (!best || Math.abs(b.t - h.t) < Math.abs(best.t - h.t))
      )
        best = b;
    }
    if (best) {
      const b = best;
      used.add(b.id);
      h.v = b.v;
      h.ghost = h.k === 38 && h.v < 43;
      h.accent = h.v > 110;
      h.conf = 1 - (1 - h.conf) * (1 - b.conf);
      h.source = "both";
      if (family(h.k) === 4) h.k = b.k;
    } else h.conf *= 0.86;
  }
  return [
    ...primary,
    ...extra
      .filter((h) => !used.has(h.id) && h.conf > 0.72)
      .map((h) => ({ ...h, conf: h.conf * 0.68 })),
  ].sort((a, b) => a.t - b.t);
}
export function constrain(hits: Hit[], kit: Kit) {
  return hits.flatMap((h) => {
    if (kit.pads.includes(h.k)) return [h];
    const k = kit.pads.find((x) => family(x) === family(h.k));
    return k ? [{ ...h, k, conf: h.conf * 0.78 }] : [];
  });
}
export async function analyze(
  a: Float32Array,
  mode: Mode,
  model: Model,
  kit: Kit,
  data: (id: Model) => Promise<Uint8Array>,
  progress: Progress,
) {
  normalize(a);
  const run = async (id: Model, start: number, len: number) => {
    const label = id === "adtof" ? "ADTOF" : "Onsets & Frames";
    progress("Loading " + label, start);
    return neural(a, id, await data(id), mode === "Maximum", (p) =>
      progress("Detecting hits · " + label, start + len * p),
    );
  };
  const hits =
    mode === "Fast"
      ? fast(a)
      : mode === "High"
        ? await run(model, 0, 1)
        : combine(await run("adtof", 0, 0.47), await run("oaf", 0.47, 0.53));
  return constrain(hits, kit);
}
