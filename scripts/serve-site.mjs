// Tiny static server for the browser tests. Serves _site/ the way GitHub
// Pages does, including the 404 page. For normal previews use `npm run serve`.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib/episodes.mjs";

const OUT = path.join(ROOT, "_site");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".xml": "application/xml",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".ico": "image/x-icon", ".txt": "text/plain",
};
const port = Number(process.env.PORT || 41739);

http
  .createServer((req, res) => {
    let file = "";
    try {
      file = path.join(OUT, decodeURIComponent(new URL(req.url, "http://localhost").pathname));
    } catch {}
    if (file.endsWith(path.sep)) file = path.join(file, "index.html");
    const found = file.startsWith(OUT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!found) file = path.join(OUT, "404.html");
    res.writeHead(found ? 200 : 404, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file)
      .on("error", (e) => {
        console.error(`Can't read ${file}: ${e.message}`);
        res.destroy();
      })
      .pipe(res);
  })
  .listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
