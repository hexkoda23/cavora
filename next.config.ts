import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * Puts the face mapping engine next to the site's own files, where the eye scan loads it.
 * This lives here, not in an npm script, because hosts may run `next build` directly.
 */
function copyScanEngine() {
  const from = join(__dirname, "node_modules/@mediapipe/tasks-vision/wasm"), to = join(__dirname, "public/scan");
  mkdirSync(to, { recursive: true });
  for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"])
    if (!existsSync(join(to, f)) || statSync(join(to, f)).size !== statSync(join(from, f)).size) copyFileSync(join(from, f), join(to, f));
}

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: __dirname },
  async redirects() {
    return [{ source: "/studio", destination: "/admin", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default (phase: string) => {
  if (phase === PHASE_PRODUCTION_BUILD || phase === PHASE_DEVELOPMENT_SERVER) copyScanEngine();
  return config;
};
