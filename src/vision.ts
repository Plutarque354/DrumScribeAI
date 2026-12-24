import { family, type Hit, type Zone } from "./model";
export function refine(
  hits: Hit[],
  zones: Zone[],
  scores: Map<string, number[]>,
) {
  return hits.map((h) => {
    const s = scores.get(h.id);
    if (!s || h.source === "edit") return h;
    const ranked = zones
      .map((z, i) => ({ k: z.k, score: s[i] }))
      .filter((x) => family(x.k) === family(h.k))
      .sort((a, b) => b.score - a.score);
    if (
      ranked.length < 2 ||
      ranked[0].score < 8 ||
      ranked[0].score < ranked[1].score * 1.55 + 3
    )
      return h;
    return {
      ...h,
      k: ranked[0].k,
      source: "vision",
      conf: Math.min(0.94, h.conf * 0.9 + 0.12),
    };
  });
}
// Frame differences are measured only near detected onsets. Never add notes.
export async function vision(
  file: Blob,
  hits: Hit[],
  zones: Zone[],
  update: (n: number) => void,
  signal: AbortSignal,
) {
  const video = document.createElement("video"),
    url = URL.createObjectURL(file);
  video.muted = true;
  video.preload = "auto";
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  function wait(name: string) {
    return new Promise<void>((resolve, reject) => {
      const clean = () => {
        clearTimeout(timer);
        video.removeEventListener(name, ok);
        video.removeEventListener("error", err);
        signal.removeEventListener("abort", err);
      };
      const ok = () => {
          clean();
          resolve();
        },
        err = () => {
          clean();
          reject(
            Error(
              signal.aborted
                ? "Stopped"
                : "This video cannot be analyzed in this browser.",
            ),
          );
        };
      const timer = setTimeout(err, 8000);
      video.addEventListener(name, ok);
      video.addEventListener("error", err);
      signal.addEventListener("abort", err);
    });
  }
  async function frame(t: number) {
    if (signal.aborted) throw Error("Stopped");
    const ready = wait("seeked");
    video.currentTime = Math.min(Math.max(0, t), video.duration - 0.001);
    await ready;
    ctx.drawImage(video, 0, 0, 256, 144);
    return ctx.getImageData(0, 0, 256, 144).data;
  }
  try {
    const ready = wait("loadeddata");
    video.src = url;
    await ready;
    const scores = new Map<string, number[]>(),
      cache = new Map<number, number[]>();
    const applicable = hits.filter(
      (h) => zones.filter((z) => family(z.k) === family(h.k)).length > 1,
    );
    if (!applicable.length)
      throw Error(
        "Mark two pads in the same detected family, such as crash and ride.",
      );
    for (const [i, h] of applicable.entries()) {
      if (!cache.has(h.t)) {
        const a = await frame(h.t - 0.061),
          b = await frame(h.t + 0.022);
        cache.set(
          h.t,
          zones.map((z) => {
            const x = 256 * z.x,
              y = 144 * z.y,
              r = 256 * z.r;
            let n = 0,
              sum = 0;
            for (
              let j = Math.max(0, Math.floor(y - r));
              j < Math.min(144, y + r);
              j++
            )
              for (
                let k = Math.max(0, Math.floor(x - r));
                k < Math.min(256, x + r);
                k++
              ) {
                if ((k - x) ** 2 + (j - y) ** 2 > r * r) continue;
                const idx = (j * 256 + k) * 4;
                sum += Math.abs(a[idx + 1] - b[idx + 1]);
                n++;
              }
            return sum / Math.max(n, 1);
          }),
        );
      }
      scores.set(h.id, cache.get(h.t)!);
      update((i + 1) / applicable.length);
    }
    return refine(hits, zones, scores);
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
