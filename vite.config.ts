import { defineConfig } from "vite";
import { copyFileSync, readdirSync } from "node:fs";
const dir = "node_modules/onnxruntime-web/dist/";
for (const f of readdirSync(dir))
  if (/^ort-wasm-simd-threaded\.(wasm|mjs)$/.test(f))
    copyFileSync(dir + f, "public/" + f);
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? "/DrumScribeAI/" : "./",
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 2500 },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
});
