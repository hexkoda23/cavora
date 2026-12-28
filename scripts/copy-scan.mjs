// Puts the face mapping engine next to the site's own files, so the eye scan loads it from here.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/scan", { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"])
  copyFileSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/scan/${f}`);
