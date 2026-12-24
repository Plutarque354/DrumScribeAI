// General MIDI is the interchange layer. A pad's family is the limit of broad-model inference.
export const instruments = [
  [36, "Kick", "BD", 0, "f/4"],
  [38, "Snare", "SN", 1, "c/5"],
  [37, "Cross-stick", "XS", 1, "c/5"],
  [40, "Rimshot", "RS", 1, "c/5"],
  [48, "High tom", "T1", 2, "e/5"],
  [47, "Mid tom", "T2", 2, "d/5"],
  [45, "Low tom", "T3", 2, "b/4"],
  [43, "Floor tom", "FT", 2, "a/4"],
  [41, "Low floor", "F2", 2, "g/4"],
  [50, "Extra tom", "T4", 2, "f/5"],
  [42, "Hi-hat", "HH", 3, "g/5"],
  [46, "Open hat", "OH", 3, "g/5"],
  [80, "Half-open hat", "½H", 3, "g/5"],
  [44, "Hat pedal", "HP", 3, "d/4"],
  [49, "Crash", "C1", 4, "a/5"],
  [57, "Crash 2", "C2", 4, "a/5"],
  [51, "Ride", "RD", 4, "f/5"],
  [53, "Ride bell", "RB", 4, "f/5"],
  [59, "Ride edge", "RE", 4, "f/5"],
  [52, "China", "CH", 4, "a/5"],
  [55, "Splash", "SP", 4, "a/5"],
  [81, "Stack", "ST", 4, "a/5"],
  [56, "Cowbell", "CB", 5, "e/5"],
  [54, "Tambourine", "TB", 5, "e/5"],
  [76, "Woodblock", "WB", 5, "d/5"],
  [39, "Claps", "CL", 5, "c/5"],
  [75, "Claves", "CV", 5, "e/5"],
] as const;
export function ins(k: number) {
  return instruments.find((i) => i[0] === k) ?? instruments[1];
}
export const family = (k: number) => ins(k)[3];
export const gm = (k: number) => (k === 80 ? 46 : k === 81 ? 52 : k);
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(n, b));
export const uid = () => crypto.randomUUID();
export function stamp(s: number) {
  return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
}
export type Mode = "Fast" | "High" | "Maximum";
export type Model = "adtof" | "oaf";
export type Kit = { pads: number[]; left: boolean; double: boolean };
export const standard: Kit = {
  pads: [36, 38, 48, 47, 43, 42, 46, 44, 49, 51, 53],
  left: false,
  double: false,
};
export type Hit = {
  id: string;
  raw: number;
  t: number;
  k: number;
  v: number;
  conf: number;
  source: string;
  accent?: boolean;
  ghost?: boolean;
  len?: number;
  grace?: boolean;
  original?: number;
};
export type Change = { bar: number; bpm: number; meter: string };
export type MapInfo = {
  bpm: number;
  meter: string;
  grid: number;
  first: number;
  changes: Change[];
  locked: boolean;
  feel: string;
};
export type Bar = Change & {
  start: number;
  end: number;
  unit: number;
  cells: number;
  grid: number;
  n: number;
  d: number;
};
export type Zone = { k: number; x: number; y: number; r: number };
export type Project = {
  id: string;
  title: string;
  artist: string;
  source: string;
  created: number;
  modified: number;
  position: number;
  favorite: boolean;
  folder: string;
  duration: number;
  cover: string;
  kit: Kit;
  hits: Hit[];
  map: MapInfo;
  mode: Mode;
  model: Model;
  stems: boolean;
  video: boolean;
  youtube: string;
  offset: number;
  wave: number[];
  zones: Zone[];
  warning: string;
  practice?: {
    rate: number;
    mix: number[];
    a: number;
    b: number;
    loop: boolean;
  };
};
export type Media = {
  file: Blob;
  converted?: Blob;
  drums?: Blob;
  backing?: Blob;
};
export type Settings = {
  kit: Kit;
  mode: Mode;
  model: Model;
  separate: boolean;
  url: string;
  light: boolean;
};
export const defaults: Settings = {
  kit: standard,
  mode: "High",
  model: "adtof",
  separate: false,
  url: "http://127.0.0.1:8765",
  light: false,
};
export type Progress = (stage: string, progress: number) => void;
export const base = () => new URL(import.meta.env.BASE_URL, location.href).href;
