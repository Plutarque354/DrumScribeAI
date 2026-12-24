import { arrange, bars, snap } from "./rhythm";
import { gm, ins, family, type Project } from "./model";
type Work = Pick<Project, "title" | "artist" | "map" | "duration" | "hits">;
const res = 3360;
export function positions(p: Work) {
  const bs = bars(p.map, p.duration);
  return p.hits.map((h) => {
    const { index, cell, time } = snap(bs, h.t);
    return {
      ...h,
      quantizedTime: time,
      bar: bs[index].bar,
      cell,
      grid: bs[index].grid,
    };
  });
}
export function midi(p: Work) {
  const bs = bars(p.map, p.duration),
    parts = arrange(bs, p.hits);
  const events: { tick: number; data: number[] }[] = [];
  function add(tick: number, ...data: number[]) {
    events.push({ tick: Math.round(tick), data });
  }
  function vlq(n: number) {
    const a = [n & 127];
    while ((n >>= 7)) a.unshift(128 | (n & 127));
    return a;
  }
  let tick = 0;
  const title = new TextEncoder().encode(p.title + " • " + p.artist);
  add(0, 255, 3, ...vlq(title.length), ...title);
  bs.forEach((b, i) => {
    const tempo = Math.round(60000000 / b.bpm);
    if (!i || b.bpm !== bs[i - 1].bpm)
      add(tick, 255, 81, 3, tempo >> 16, (tempo >> 8) & 255, tempo & 255);
    if (!i || b.n !== bs[i - 1].n || b.d !== bs[i - 1].d)
      add(tick, 255, 88, 4, b.n, Math.log2(b.d), 24, 8);
    const unit = res / b.grid;
    for (const c of parts[i].flat()) {
      const start = tick + c.cell * unit;
      const gap = Math.min(
        res / 16,
        Math.floor((c.len * unit) / (c.grace.length + 1)),
      );
      const at = Math.max(0, start - c.grace.length * gap);
      c.grace.forEach((h, i) => {
        add(at + i * gap, 153, gm(h.k), h.v);
        add(at + (i + 1) * gap - 1, 137, gm(h.k), 0);
      });
      for (const h of c.notes) {
        const t = at + c.grace.length * gap,
          k = gm(h.k);
        add(t, 153, k, h.v);
        add(start + c.len * unit, 137, k, 0);
      }
    }
    tick += unit * b.cells;
  });
  add(tick, 255, 47, 0);
  const track: number[] = [];
  let prev = 0;
  for (const e of events.sort((a, b) => a.tick - b.tick)) {
    track.push(...vlq(e.tick - prev), ...e.data);
    prev = e.tick;
  }
  const n = track.length;
  return Uint8Array.from([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    res >> 8,
    res & 255,
    77,
    84,
    114,
    107,
    n >>> 24,
    (n >> 16) & 255,
    (n >> 8) & 255,
    n & 255,
    ...track,
  ]);
}
export function xml(p: Work) {
  const bs = bars(p.map, p.duration),
    parts = arrange(bs, p.hits);
  const esc = (x: string) =>
    x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const keys = [...new Set(p.hits.map((h) => h.k))];
  let s =
    '<?xml version="1.0" encoding="utf-8"?><score-partwise version="4.0"><work><work-title>' +
    esc(p.title) +
    '</work-title></work><identification><creator type="composer">' +
    esc(p.artist) +
    '</creator></identification><part-list><score-part id="P1"><part-name>Drums</part-name>';
  for (const k of keys)
    s +=
      '<score-instrument id="P1-I' +
      k +
      '"><instrument-name>' +
      ins(k)[1] +
      "</instrument-name></score-instrument>";
  for (const k of keys)
    s +=
      '<midi-instrument id="P1-I' +
      k +
      '"><midi-channel>10</midi-channel><midi-unpitched>' +
      (gm(k) + 1) +
      "</midi-unpitched></midi-instrument>";
  s += '</score-part></part-list><part id="P1">';
  for (const [i, b] of bs.entries()) {
    s +=
      '<measure number="' +
      b.bar +
      '"><attributes><divisions>' +
      res +
      "</divisions><time><beats>" +
      b.n +
      "</beats><beat-type>" +
      b.d +
      "</beat-type></time><clef><sign>percussion</sign><line>2</line></clef></attributes>";
    if (!i || b.bpm !== bs[i - 1].bpm)
      s +=
        "<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>" +
        b.bpm +
        '</per-minute></metronome></direction-type><sound tempo="' +
        b.bpm +
        '"/></direction>';
    for (const [voice, chords] of parts[i].entries()) {
      if (voice)
        s +=
          "<backup><duration>" +
          Math.round((b.cells * res) / b.grid) +
          "</duration></backup>";
      for (const c of chords) {
        for (const g of c.grace) {
          const pos = ins(g.k)[4];
          s +=
            '<note><grace slash="yes"/><unpitched><display-step>' +
            pos[0].toUpperCase() +
            "</display-step><display-octave>" +
            pos[2] +
            '</display-octave></unpitched><instrument id="P1-I' +
            g.k +
            '"/><voice>' +
            (voice + 1) +
            "</voice><type>16th</type></note>";
        }
        const type = (
          {
            4: "quarter",
            8: "eighth",
            16: "16th",
            32: "32nd",
            64: "64th",
          } as Record<number, string>
        )[c.den];
        for (let j = 0; j < Math.max(1, c.notes.length); j++) {
          const h = c.notes[j],
            pos = h ? ins(h.k)[4] : "c/5";
          s +=
            "<note" +
            (h ? ' dynamics="' + Math.round((h.v / 90) * 100) + '"' : "") +
            ">" +
            (j ? "<chord/>" : "") +
            (h
              ? "<unpitched><display-step>" +
                pos[0].toUpperCase() +
                "</display-step><display-octave>" +
                pos[2] +
                "</display-octave></unpitched>"
              : "<rest/>");
          s +=
            "<duration>" +
            Math.round((c.len * res) / b.grid) +
            "</duration>" +
            (h ? '<instrument id="P1-I' + h.k + '"/>' : "") +
            "<voice>" +
            (voice + 1) +
            "</voice><type>" +
            type +
            "</type>";
          if (c.num > 1)
            s +=
              "<time-modification><actual-notes>" +
              c.num +
              "</actual-notes><normal-notes>" +
              c.inTime +
              "</normal-notes></time-modification>";
          if (h)
            s +=
              "<stem>" +
              (voice ? "down" : "up") +
              "</stem><notehead" +
              (h.ghost ? ' parentheses="yes"' : "") +
              ">" +
              (h.k === 46 ? "circle-x" : family(h.k) >= 3 ? "x" : "normal") +
              "</notehead>";
          if (h?.accent)
            s +=
              "<notations><articulations><accent/></articulations></notations>";
          s += "</note>";
        }
      }
    }
    s += "</measure>";
  }
  return s + "</part></score-partwise>";
}
export function save(
  name: string,
  content: Uint8Array | string | Blob,
  type = "application/octet-stream",
) {
  const url = URL.createObjectURL(
    content instanceof Blob
      ? content
      : new Blob(
          [typeof content === "string" ? content : content.slice().buffer],
          { type },
        ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
