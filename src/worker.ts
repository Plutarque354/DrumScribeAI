import * as ort from "onnxruntime-web/wasm";
import { analyze } from "./recognize";
import { estimate } from "./rhythm";
self.onmessage = async ({ data: d }) => {
  try {
    ort.env.wasm.wasmPaths = d.url;
    const progress = (stage: string, progress: number) =>
      postMessage({ stage, progress });
    const hits = await analyze(
      d.audio,
      d.mode,
      d.model,
      d.kit,
      async (id) => {
        let r = await fetch(d.url + id + ".onnx");
        if (!r.ok)
          throw Error(
            "Model unavailable. Reconnect and try again, or select Fast.",
          );
        return new Uint8Array(await r.arrayBuffer());
      },
      (s, p) => progress(s, 0.93 * p),
    );
    progress("Mapping beats and measures", 0.94);
    const map = estimate(hits, d.audio.length / 44100);
    postMessage({ hits, map });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
