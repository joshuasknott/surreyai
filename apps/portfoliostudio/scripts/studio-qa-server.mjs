import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
const root = resolve(import.meta.dirname, "..");
const pages = resolve(root, "output/studio-integration/pages");
const publicDir = resolve(root, "public");
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1:5198");
    const isAsset = /^\/(fonts\/|images\/|portfolio-fonts\.css$)/.test(
      url.pathname,
    );
    const base = isAsset ? publicDir : pages;
    const file = resolve(
      base,
      decodeURIComponent(url.pathname).replace(/^\/+/, ""),
    );
    if (!file.startsWith(base + sep)) throw Error("Invalid path");
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type":
        {
          ".html": "text/html; charset=utf-8",
          ".css": "text/css",
          ".woff2": "font/woff2",
          ".webp": "image/webp",
        }[extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}).listen(5198, "127.0.0.1", () =>
  console.log("Production-renderer visual QA: http://127.0.0.1:5198/"),
);
