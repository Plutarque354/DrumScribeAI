import { get, set, setMany, delMany, entries } from "idb-keyval";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import {
  base,
  uid,
  type Settings,
  type Media,
  type Project,
  type Progress,
  type Hit,
  type MapInfo,
  ins,
} from "./model";
import { positions, save } from "./formats";
export const list = async () =>
  (await entries())
    .filter(([k]) => String(k).startsWith("p/"))
    .map((x) => x[1] as Project);
export const media = (id: string) => get<Media>("m/" + id);
export const store = (p: Project, m?: Media) =>
  m
    ? setMany([
        ["p/" + p.id, p],
        ["m/" + p.id, m],
      ])
    : set("p/" + p.id, p);
export const remove = (id: string) => delMany(["m/" + id, "p/" + id]);
export const safeName = (s: string) =>
  s.replace(/[^a-zA-Z0-9éèîàç_-]+/g, "-").slice(0, 85) || "DrumScribe";
export function youtubeId(s: string) {
  if (!s.trim()) return "";
  const url = new URL(s),
    domain = url.hostname.replace(/^(m\.|www\.|music\.)/, "");
  const id =
    domain === "youtu.be"
      ? url.pathname.slice(1)
      : ["youtube.com", "youtube-nocookie.com"].includes(domain)
        ? url.searchParams.get("v") || url.pathname.split("/")[2]
        : "";
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id))
    throw Error("Use a YouTube video or Shorts link.");
  return id;
}
export function urlFor(url: string) {
  const u = new URL(url);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)
  )
    throw Error("Use a local engine on 127.0.0.1 or localhost.");
  return u.origin;
}
export async function convert(file: Blob, s: Settings) {
  const body = new FormData();
  body.append("file", file, "media");
  let res: Response;
  try {
    res = await fetch(urlFor(s.url) + "/process?separate=" + s.separate, {
      method: "POST",
      headers: { "X-DrumScribe": "1" },
      body,
    });
  } catch {
    throw Error(
      "Could not reach the engine. Run Start-Engine.cmd and open the local studio, or use browser-compatible audio without separation.",
    );
  }
  if (!res.ok)
    throw Error(
      (await res.json()).detail || "The engine could not process this file.",
    );
  const z = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const wav = (k: string) =>
    z[k + ".wav"]
      ? new Blob([z[k + ".wav"].slice().buffer], { type: "audio/wav" })
      : undefined;
  return {
    converted: wav("converted"),
    drums: wav("drums"),
    backing: wav("backing"),
  };
}
export async function decode(b: Blob) {
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(
    await b.arrayBuffer(),
  );
}
function thumbnail(file: Blob) {
  return new Promise<string>((resolve) => {
    const v = document.createElement("video"),
      url = URL.createObjectURL(file);
    const finish = (data: string) => {
      clearTimeout(timer);
      v.onerror = v.onseeked = null;
      URL.revokeObjectURL(url);
      resolve(data);
    };
    const timer = setTimeout(() => finish(""), 5000);
    v.onloadedmetadata = () =>
      (v.currentTime = Math.min(0.65, v.duration * 0.3));
    v.onerror = () => finish("");
    v.onseeked = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 420;
      canvas.height = Math.round((420 * v.videoHeight) / v.videoWidth);
      canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
      finish(canvas.toDataURL("image/webp", 0.75));
    };
    v.muted = true;
    v.src = url;
  });
}
const analyze = (arr: Float32Array, s: Settings, progress: Progress) =>
  new Promise<{ hits: Hit[]; map: MapInfo }>((resolve, reject) => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    w.onmessage = ({ data: d }) => {
      if (d.error) {
        w.terminate();
        reject(Error(d.error));
      } else if (d.hits) {
        w.terminate();
        resolve(d);
      } else progress(d.stage, 0.16 + 0.8 * d.progress);
    };
    w.onerror = (e) => {
      w.terminate();
      reject(
        Error(
          e.message ||
            "The analysis worker failed to start. Reload and try again.",
        ),
      );
    };
    w.postMessage(
      { audio: arr, mode: s.mode, model: s.model, kit: s.kit, url: base() },
      [arr.buffer],
    );
  });
export async function transcribe(
  file: File,
  s: Settings,
  youtube: string,
  progress: Progress,
  demo = false,
  previous?: Project,
) {
  progress("Reading your recording", 0.02);
  const video =
    file.type.startsWith("video/") || /\.(mov|webm|mp4|mkv)$/i.test(file.name);
  let title = previous?.title || file.name.replace(/\.[^.]+$/, ""),
    artist = previous?.artist || "",
    cover = previous?.cover || "";
  if (!demo && !previous) {
    try {
      const { parseBlob } = await import("music-metadata");
      const { common } = await parseBlob(file);
      title = common.title || title;
      artist = common.artist || artist;
      const pic = common.picture?.[0];
      if (
        pic &&
        pic.data.byteLength < 3000000 &&
        ["image/jpeg", "image/png", "image/webp"].includes(pic.format)
      ) {
        const reader = new FileReader();
        cover = await new Promise((r) => {
          reader.onload = () => r(String(reader.result));
          reader.onerror = () => r("");
          reader.readAsDataURL(
            new Blob([pic.data.slice().buffer], { type: pic.format }),
          );
        });
      }
    } catch {}
    if (video) cover = (await thumbnail(file)) || cover;
    if (youtube) {
      cover = "https://i.ytimg.com/vi/" + youtube + "/hqdefault.jpg";
      try {
        const res = await fetch(
          "https://www.youtube.com/oembed?format=json&url=" +
            encodeURIComponent("https://www.youtube.com/watch?v=" + youtube),
          { signal: AbortSignal.timeout(4000) },
        );
        if (res.ok) {
          const o = await res.json();
          title = o.title || title;
          artist = artist || o.author_name;
        }
      } catch {}
    }
  }
  const m: Media = { file };
  let audio: AudioBuffer | undefined;
  if (!s.separate) {
    try {
      audio = await decode(file);
    } catch {}
  }
  if (!audio) {
    progress(
      s.separate ? "Separating drums with Demucs" : "Decoding with FFmpeg",
      0.09,
    );
    Object.assign(m, await convert(file, s));
    audio = await decode(m.drums || m.converted!);
  }
  progress("Preparing waveform", 0.15);
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const a = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++)
      mono[i] += a[i] / audio.numberOfChannels;
  }
  const wave = Array.from({ length: 700 }, (_, i) => {
    let peak = 0;
    for (
      let j = Math.floor((i * mono.length) / 700);
      j < ((i + 1) * mono.length) / 700;
      j += 4
    )
      peak = Math.max(peak, Math.abs(mono[j]));
    return peak;
  });
  const { hits, map } = await analyze(mono, s, progress);
  const now = Date.now();
  progress("Saving the session", 0.98);
  const p: Project = {
    id: previous?.id || uid(),
    title: demo ? "Studio Take" : title,
    artist: demo ? "DrumScribe Sessions" : artist,
    source: previous?.source || file.name,
    created: previous?.created || now,
    modified: now,
    practice: previous?.stems === !!m.drums ? previous?.practice : undefined,
    folder: previous?.folder || "",
    favorite: previous?.favorite || false,
    duration: audio.duration,
    video,
    youtube,
    offset: previous?.offset || 0,
    position: previous?.position || 0,
    cover,
    kit: s.kit,
    hits,
    map,
    mode: s.mode,
    model: s.model,
    stems: !!m.drums,
    wave,
    zones: previous?.zones || [],
    warning: hits.length
      ? ""
      : "No matching hits found. Try another model, inspect the kit or add notes manually.",
  };
  await store(p, m);
  return p;
}
export async function backup(p: Project) {
  const m = await media(p.id);
  if (!m) throw Error("Original recording unavailable");
  const z: Record<string, Uint8Array> = {
    "project.json": strToU8(
      JSON.stringify({
        version: 1,
        p,
        positions: positions(p),
        type: m.file.type,
      }),
    ),
  };
  for (const [k, v] of Object.entries(m))
    if (v) z[k] = new Uint8Array(await v.arrayBuffer());
  save(
    safeName(p.title) + ".drumscribe.zip",
    zipSync(z, { level: 0 }),
    "application/zip",
  );
}
export async function restore(file: Blob) {
  const z = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) =>
      ["project.json", "file", "converted", "drums", "backing"].includes(
        f.name,
      ) && f.compression === 0,
  });
  const { p, version, type } = JSON.parse(strFromU8(z["project.json"])) as {
    p: Project;
    version: number;
    type: string;
  };
  if (
    version !== 1 ||
    !z.file ||
    !p?.map ||
    !Array.isArray(p.hits) ||
    !Array.isArray(p.wave) ||
    !p.wave.every(Number.isFinite) ||
    !Array.isArray(p.kit?.pads) ||
    !p.kit.pads.length ||
    !p.kit.pads.every((k) => ins(k)[0] === k) ||
    !Array.isArray(p.map.changes) ||
    !Array.isArray(p.zones) ||
    ![p.title, p.source, p.artist, p.folder, p.youtube, p.cover].every(
      (x) => typeof x === "string",
    ) ||
    !Number.isFinite(p.position) ||
    p.position < 0 ||
    p.position > p.duration + 0.01 ||
    (p.practice &&
      (!Array.isArray(p.practice.mix) ||
        p.practice.mix.length !== 5 ||
        !p.practice.mix.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
        ![0.25, 0.5, 0.75, 1, 1.25, 1.5].includes(p.practice.rate) ||
        !Number.isFinite(p.practice.a) ||
        !Number.isFinite(p.practice.b) ||
        p.practice.a < 0 ||
        p.practice.a >= p.practice.b ||
        p.practice.b > p.duration + 0.01)) ||
    !Number.isFinite(p.duration) ||
    p.duration <= 0 ||
    p.duration > 86400 ||
    !Number.isFinite(p.map.first) ||
    p.map.first < 0 ||
    p.map.first > p.duration ||
    ![1, 2, 3, 4, 5, 6, 7, 8, 12, 16].includes(p.map.grid) ||
    ![p.map, ...p.map.changes].every(
      (c) =>
        /^(?:[1-9]|1[0-9])\/(4|8)$/.test(c.meter) &&
        Number.isFinite(c.bpm) &&
        c.bpm >= 20 &&
        c.bpm <= 400,
    ) ||
    p.hits.some(
      (h) =>
        !Number.isFinite(h.t) ||
        !Number.isFinite(h.v) ||
        h.v < 1 ||
        h.v > 127 ||
        !Number.isFinite(h.conf) ||
        ins(h.k)[0] !== h.k,
    )
  )
    throw Error("This is not a supported DrumScribe project backup.");
  if (p.youtube && !/^[\w-]{11}$/.test(p.youtube))
    throw Error("Invalid YouTube reference.");
  if (
    !/^(data:image\/(png|jpeg|webp);base64,|https:\/\/i\.ytimg\.com\/)/.test(
      p.cover,
    )
  )
    p.cover = "";
  p.id = uid();
  p.modified = Date.now();
  const m: Media = { file: new Blob([z.file.slice().buffer], { type }) };
  for (const k of ["converted", "drums", "backing"] as const)
    if (z[k]) m[k] = new Blob([z[k].slice().buffer], { type: "audio/wav" });
  await store(p, m);
  return p;
}
