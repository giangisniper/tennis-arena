/**
 * Tiny dependency-free static file server for the exported site.
 *   node scripts/serve-static.ts [dir=out] [port=4173]
 * Binds to 127.0.0.1 only. Local preview and end-to-end tests; never a production server.
 */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

const root = path.resolve(process.argv[2] ?? 'out')
const port = Number(process.argv[3] ?? 4173)

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
}

async function isFile(candidate: string): Promise<boolean> {
  try {
    return (await stat(candidate)).isFile()
  } catch {
    return false
  }
}

async function resolveFile(urlPath: string): Promise<string | null> {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, '')
  const base = path.join(root, clean)
  if (base !== root && !base.startsWith(root + path.sep)) return null // path traversal guard
  for (const candidate of [base, `${base}.html`, path.join(base, 'index.html')]) {
    if (await isFile(candidate)) return candidate
  }
  return null
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const file = await resolveFile(url.pathname)
    if (file === null) {
      const notFound = path.join(root, '404.html')
      const body = (await isFile(notFound)) ? await readFile(notFound) : 'Not found'
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' })
      res.end(body)
      return
    }
    const type = TYPES[path.extname(file)] ?? 'application/octet-stream'
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
    res.end(await readFile(file))
  } catch {
    res.writeHead(400)
    res.end('Bad request')
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}`)
})
