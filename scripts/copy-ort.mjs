// Copies the ONNX Runtime Web WebAssembly files into public/ort so offline
// speech recognition loads them from this site (no internet needed once cached).
// Runs after npm install; public/ort is git-ignored.
import { copyFileSync, mkdirSync } from "node:fs";
const from = new URL("../node_modules/onnxruntime-web/dist/", import.meta.url);
const to = new URL("../public/ort/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) copyFileSync(new URL(f, from), new URL(f, to));
console.log("copied ONNX Runtime Web files to public/ort");
