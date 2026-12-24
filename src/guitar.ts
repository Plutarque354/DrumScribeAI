import { model as m, Settings, exporter, importer } from "@coderline/alphatab";
import { unzipSync, strFromU8 } from "fflate";
import { arrange, bars } from "./rhythm";
import { family, gm, clamp, type Project } from "./model";
type Work = Pick<Project, "title" | "artist" | "map" | "duration" | "hits">;
const lines: Record<number, number> = {
  36: 7,
  38: 3,
  37: 3,
  40: 3,
  48: 1,
  47: 2,
  45: 4,
  43: 5,
  41: 6,
  50: 0,
  42: -1,
  44: 9,
  46: -1,
  80: -1,
  49: -2,
  57: -2,
  51: 0,
  53: 0,
  59: 0,
  52: -3,
  55: -2,
  81: -2,
};
function articulation(k: number) {
  const kind =
    (
      {
        49: "crash",
        57: "crash",
        52: "china",
        81: "china",
        55: "splash",
        56: "cowbell",
        54: "tambourine",
        39: "handClap",
      } as Record<number, string>
    )[k] ||
    ["kickDrum", "snare", "tom", "hiHat", "ride", "woodblock"][family(k)];
  const font = m.MusicFontSymbol;
  const head =
    k === 46
      ? font.NoteheadCircleX
      : k === 80
        ? font.NoteheadCircleSlash
        : k === 53
          ? font.NoteheadDiamondWhite
          : family(k) >= 3 || k === 37
            ? font.NoteheadXBlack
            : font.NoteheadBlack;
  return new m.InstrumentArticulation(kind, lines[k] ?? 2, gm(k), head);
}
export function guitar(p: Work) {
  const settings = new Settings(),
    score = new m.Score(),
    tr = new m.Track(),
    st = new m.Staff();
  score.title = p.title;
  score.artist = p.artist;
  score.tempo = Math.round(p.map.bpm);
  score.addTrack(tr);
  tr.name = "Drums";
  tr.shortName = "Dr.";
  tr.playbackInfo.primaryChannel = 9;
  tr.playbackInfo.secondaryChannel = 9;
  tr.playbackInfo.program = 0;
  tr.addStaff(st);
  st.isPercussion = true;
  st.showTablature = false;
  st.showStandardNotation = true;
  // GPIF's InstrumentArticulation is a zero-based reference into this track's table.
  const keys = [...new Set(p.hits.map((h) => h.k))];
  tr.percussionArticulations.push(...keys.map(articulation));
  const bs = bars(p.map, p.duration),
    parts = arrange(bs, p.hits);
  for (const [i, b] of bs.entries()) {
    const master = new m.MasterBar();
    master.timeSignatureNumerator = b.n;
    master.timeSignatureDenominator = b.d;
    master.isAnacrusis = b.bar === 0;
    if (!i || b.bpm !== bs[i - 1].bpm)
      master.tempoAutomations.push(
        m.Automation.buildTempoAutomation(false, 0, Math.round(b.bpm), 2),
      );
    score.addMasterBar(master);
    const bar = new m.Bar();
    bar.clef = m.Clef.Neutral;
    st.addBar(bar);
    for (const chords of parts[i]) {
      const voice = new m.Voice();
      bar.addVoice(voice);
      for (const c of chords) {
        for (const hit of c.grace) {
          const grace = new m.Beat();
          grace.graceType = m.GraceType.BeforeBeat;
          grace.duration = m.Duration.Sixteenth;
          grace.dynamics = clamp(Math.floor(hit.v / 16), 0, 7);
          voice.addBeat(grace);
          const note = new m.Note();
          note.percussionArticulation = keys.indexOf(hit.k);
          note.isGhost = !!hit.ghost;
          grace.addNote(note);
        }
        const beat = new m.Beat();
        voice.addBeat(beat);
        beat.duration = c.den;
        if (c.num !== 1) {
          beat.tupletNumerator = c.num;
          beat.tupletDenominator = c.inTime;
        }
        if (c.notes.length)
          beat.dynamics = clamp(
            Math.floor(Math.max(...c.notes.map((h) => h.v)) / 16),
            0,
            7,
          );
        for (const h of c.notes) {
          const note = new m.Note();
          note.percussionArticulation = keys.indexOf(h.k);
          note.isGhost = !!h.ghost;
          note.accentuated = h.accent
            ? m.AccentuationType.Normal
            : m.AccentuationType.None;
          beat.addNote(note);
        }
      }
    }
  }
  score.finish(settings);
  const file = new exporter.Gp7Exporter().export(score, settings);
  const data = unzipSync(file),
    gpif = strFromU8(data["Content/score.gpif"]);
  if (strFromU8(data.VERSION) !== "7.0" || !gpif.includes("<GPVersion>7"))
    throw Error("Invalid Guitar Pro version");
  const check = importer.ScoreLoader.loadScoreFromBytes(file, settings);
  const back = check.tracks[0].staves[0];
  const mapping = check.tracks[0].percussionArticulations;
  const notes = back.bars.flatMap((b) =>
    b.voices.flatMap((v) =>
      v.beats.flatMap((t) =>
        t.notes.map((n) => mapping[n.percussionArticulation]?.outputMidiNumber),
      ),
    ),
  );
  if (
    !back.isPercussion ||
    back.bars.length !== bs.length ||
    notes.sort().join() !==
      p.hits
        .map((h) => gm(h.k))
        .sort()
        .join()
  )
    throw Error(
      "Guitar Pro round-trip lost notes or drum mappings. Save a project backup.",
    );
  return file;
}
