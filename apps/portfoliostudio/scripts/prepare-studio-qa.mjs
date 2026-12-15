import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
await build({
  entryPoints: ["scripts/verify-studio-rendering.ts"],
  outfile: "output/studio-integration/render.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  jsx: "automatic",
  plugins: [
    {
      name: "raw-styles",
      setup(b) {
        b.onResolve({ filter: /\.css\?raw$/ }, (a) => ({
          path: resolve(a.resolveDir, a.path.replace(/\?raw$/, "")),
          namespace: "raw-css",
        }));
        b.onLoad({ filter: /.*/, namespace: "raw-css" }, async (a) => ({
          contents: await readFile(a.path, "utf8"),
          loader: "text",
        }));
        b.onLoad({ filter: /\.css$/ }, () => ({
          contents: "",
          loader: "text",
        }));
      },
    },
  ],
});
await import("../output/studio-integration/render.mjs?" + Date.now());
