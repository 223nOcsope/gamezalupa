import { createServer } from "node:http"
import { createReadStream, statSync } from "node:fs"
import { resolve, extname } from "node:path"
import { attach } from "./network"

const dev = process.argv.includes("--dev")
  ? await (await import("vite")).createServer({ server: { middlewareMode: true, hmr: false } })
  : null
const root = resolve("dist/client")
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".woff2": "font/woff2",
  ".json": "application/json",
}
const server = createServer((req, res) => {
  if (req.url === "/health") {
    res.end("ok")
    return
  }
  if (dev) {
    dev.middlewares(req, res)
    return
  }
  const url = (req.url || "/").split("?")[0]
  const path = resolve(root, "." + (url === "/" ? "/index.html" : url))
  if (!path.startsWith(root + "/") || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404)
    res.end()
    return
  }
  res.setHeader("content-type", mime[extname(path)] || "application/octet-stream")
  res.setHeader("X-Content-Type-Options", "nosniff")
  res.setHeader(
    "Cache-Control",
    url.startsWith("/assets/") ? "public,max-age=31536000,immutable" : "no-cache",
  )
  createReadStream(path)
    .on("error", () => res.destroy())
    .pipe(res)
})
attach(server)
server.listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log("Рунопад • " + (process.env.PORT || 3000)),
)
