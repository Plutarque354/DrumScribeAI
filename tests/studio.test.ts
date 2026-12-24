import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { analyze, constrain, fast } from "../src/recognize";
import { gm, standard, type Project, type Hit, type Model } from "../src/model";
import { estimate, bars, snap, arrange, grids, meters } from "../src/rhythm";
import { midi, xml, positions } from "../src/formats";
import { guitar } from "../src/guitar";
import { refine } from "../src/vision";
import { strFromU8, unzipSync } from "fflate";
const raw = execFileSync(
  "ffmpeg",
  [
    "-v",
    "error",
    "-i",
    "public/studio-take.mp3",
    "-ar",
    "44100",
    "-ac",
    "1",
    "-f",
    "f32le",
    "-",
  ],
  { maxBuffer: 8e6 },
);
const a = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const weights = async (m: Model) => readFileSync("public/" + m + ".onnx");
const run = (mode: "High" | "Maximum") =>
  analyze(a.slice(), mode, "adtof", standard, weights, () => {});
const hits = await run("High"),
  map = estimate(hits, a.length / 44100);
const p = {
  title: "Studio Take",
  artist: "DrumScribe Sessions",
  duration: a.length / 44100,
  hits,
  map,
};
test("the neural worker core recognizes the drum recording and tempo", () => {
  assert.ok(hits.length > 75 && hits.length < 125);
  assert.ok(
    hits.every(
      (h) => h.t >= 0 && h.t < p.duration && h.conf >= 0 && h.conf <= 1,
    ),
  );
  assert.ok(new Set(hits.map((h) => h.k)).size >= 4);
  assert.ok(Math.abs(map.bpm - 105) < 2);
  assert.equal(map.meter, "4/4");
  assert.ok(
    hits.find(
      (h, i) =>
        i > 0 && Math.abs(h.t - hits[i - 1].t) < 0.02 && h.k !== hits[i - 1].k,
    ),
  );
});
test("maximum mode runs both models and finds shared attacks", async () => {
  const out = await run("Maximum");
  assert.ok(out.filter((h) => h.source === "both").length > 16);
});
test("Fast mode is audio dependent and kit restrictions apply", () => {
  assert.equal(fast(new Float32Array(44100)).length, 0);
  assert.ok(fast(a).length > 10);
  const out = constrain(hits, { ...standard, pads: [36] });
  assert.ok(out.length > 0 && out.every((h) => h.k === 36));
});
test("all meter and grid pairs fill both voices", () => {
  for (const meter of meters)
    for (const grid of Object.keys(grids).map(Number)) {
      const bs = bars({ ...map, meter, grid }, 5);
      arrange(
        bs,
        hits.filter((h) => h.t < 5),
      ).forEach((parts, i) =>
        parts.forEach((part) => {
          assert.equal(
            part.reduce((n, c) => n + c.len, 0),
            bs[i].cells,
          );
          assert.ok(part.every((c) => [4, 8, 16, 32, 64].includes(c.den)));
        }),
      );
    }
});
test("map changes stay aligned to the bar and preserve originals", () => {
  const before = JSON.stringify(hits);
  const m = { ...map, changes: [{ bar: 2, bpm: 89, meter: "7/8" }] };
  const bs = bars(m, p.duration);
  assert.equal(bs[1].bpm, 89);
  assert.equal(bs[0].end, bs[1].start);
  assert.deepEqual(snap(bs, bs[1].start - 0.005), {
    index: 1,
    time: bs[1].start,
    cell: 0,
  });
  assert.equal(bars({ ...m, locked: true }, 5)[1].bpm, map.bpm);
  assert.equal(positions({ ...p, map: m })[5].raw, hits[5].raw);
  assert.equal(before, JSON.stringify(hits));
});
test("visual refinement only disambiguates the same family at an audio onset", () => {
  const h = hits.find((h) => h.k === 49)!;
  const out = refine(
    [h],
    [49, 51, 36].map((k) => ({ k, r: 0.1, x: 0, y: 0 })),
    new Map([[h.id, [1, 43, 90]]]),
  );
  assert.equal(out[0].k, 51);
  assert.equal(out[0].raw, h.raw);
  assert.equal(out.length, 1);
});
test("GP7 round-trip, MIDI, MusicXML and optional validation files", () => {
  const g = guitar(p),
    z = unzipSync(g),
    gpif = strFromU8(z["Content/score.gpif"]);
  assert.equal(strFromU8(z.VERSION), "7.0");
  assert.equal((gpif.match(/<Note id=/g) || []).length, hits.length);
  assert.ok(gpif.includes("<GPVersion>7") && gpif.includes("Studio Take"));
  const mid = midi(p),
    mx = xml(p);
  assert.equal(strFromU8(mid.slice(0, 4)), "MThd");
  assert.equal((mx.match(/<unpitched>/g) || []).length, hits.length);
  if (process.env.SAMPLE_DIR) {
    const d = process.env.SAMPLE_DIR;
    mkdirSync(d, { recursive: true });
    for (const [ext, v] of Object.entries({
      gp: g,
      mid,
      musicxml: mx,
      json: JSON.stringify(positions(p)),
    }))
      writeFileSync(d + "/Studio-Take." + ext, v);
  }
});
test("GP7 keeps tuplets, tempo, titles, accents, ghost notes and odd meters", () => {
  const h = hits.map((x, i) => ({ ...x, accent: i === 4, ghost: i === 2 }));
  const z = unzipSync(
    guitar({
      ...p,
      hits: h,
      map: { ...map, grid: 3, changes: [{ bar: 2, meter: "7/8", bpm: 93 }] },
    }),
  );
  const x = strFromU8(z["Content/score.gpif"]);
  for (const tag of [
    "PrimaryTuplet",
    "7/8",
    "93 2",
    "Accent",
    "AntiAccent",
    "DrumScribe Sessions",
  ])
    assert.ok(x.includes(tag), tag);
});
test("coarse grids preserve repeated strokes in GP7 and MusicXML", () => {
  const take = { ...p, map: { ...map, grid: 1 } };
  const packed = arrange(bars(take.map, p.duration), hits).flat(2);
  assert.ok(packed.some((c) => c.grace.length));
  assert.equal(
    packed.flatMap((c) => [...c.notes, ...c.grace]).length,
    hits.length,
  );
  const gp = strFromU8(unzipSync(guitar(take))["Content/score.gpif"]);
  assert.ok(gp.includes("<GraceNotes>"));
  assert.ok(xml(take).includes('<grace slash="yes"/>'));
});
test("all grid options cover the exact pickup duration", () => {
  for (const grid of Object.keys(grids).map(Number)) {
    const pickup = bars({ ...map, grid, first: 0.105 }, p.duration);
    assert.equal(pickup[0].bar, 0);
    assert.ok(Math.abs(pickup[0].end - 0.105) < 1e-8);
    for (const part of arrange(pickup, hits)[0])
      assert.equal(
        part
          .reduce((d, ch) => d + ((4 / ch.den) * ch.inTime) / ch.num, 0)
          .toFixed(6),
        (0.25).toFixed(6),
      );
  }
});
