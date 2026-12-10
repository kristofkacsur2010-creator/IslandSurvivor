// Tiny zero-dependency static server for the game.
import { extname, join, normalize } from "node:path";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = import.meta.dir;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

Bun.serve({
  port: PORT,
  hostname: HOST,
  async fetch(req) {
    const url = new URL(req.url);
    let path = decodeURIComponent(url.pathname);
    if (path === "/") path = "/index.html";

    const safe = normalize(path).replace(/^(\.\.[/\\])+/, "");
    const file = Bun.file(join(ROOT, safe));

    if (await file.exists()) {
      const type = MIME[extname(safe)] || "application/octet-stream";
      return new Response(file, {
        headers: { "Content-Type": type, "Cache-Control": "no-cache" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
});

console.log(`Island Survivor running at http://${HOST}:${PORT}`);
