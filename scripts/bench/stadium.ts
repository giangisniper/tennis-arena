/**
 * Rendering benchmark of the 3D arena in headless Chromium.
 *
 *   pnpm build && PW_CHROMIUM_PATH=/path/to/chromium pnpm bench:3d [--seconds 10] [--out file.json]
 *
 * HONESTY NOTE: headless Chromium on a machine without a GPU renders WebGL in SOFTWARE (SwiftShader).
 * The numbers are therefore a worst-case CPU rasteriser figure for relative comparison between
 * presets and for regression checks, NOT the frame rate a user with a real GPU would see. The
 * report records the renderer string so the result is never mistaken for a GPU measurement.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'

const root = path.resolve(import.meta.dirname, '..', '..')
const args = process.argv.slice(2)
const argOf = (name: string, fallback: string): string => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback
}
const seconds = Number(argOf('--seconds', '10'))
const layoutArg = argOf('--layout', 'approved')
const surroundArg = argOf('--surround', 'approved')
const standsArg = argOf('--stands', '')
const outFile = argOf('--out', path.join(root, 'generated', 'bench', 'stadium-bench.json'))
const PORT = 4177
const VIEWPORTS = [
  { name: 'desktop 1280x800', width: 1280, height: 800, touch: false },
  { name: 'phone 390x844', width: 390, height: 844, touch: true },
] as const
const QUALITIES = ['low', 'balanced', 'high'] as const

interface Run {
  viewport: string
  quality: string
  canvas: string
  pixelRatio: number
  firstFrameMs: number
  dataLoadMs: number
  sceneBuildMs: number
  drawCalls: number
  triangles: number
  geometries: number
  chairTriangles: number
  liveSeatTriangles: number
  idleFramesIn3s: number
  movingFrames: number
  movingSeconds: number
  movingFps: number
  avgFrameMs: number
  jsHeapMb: number | null
}

function bundleSizes(): {
  totalJsKb: number
  totalJsGzipKb: number
  chunks: { file: string; kb: number; gzipKb: number }[]
} {
  const dir = path.join(root, 'out', '_next', 'static', 'chunks')
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'))
  const rows = files.map((file) => {
    const buf = readFileSync(path.join(dir, file))
    return { file, kb: buf.length / 1024, gzipKb: gzipSync(buf).length / 1024 }
  })
  rows.sort((a, b) => b.kb - a.kb)
  return {
    totalJsKb: rows.reduce((s, r) => s + r.kb, 0),
    totalJsGzipKb: rows.reduce((s, r) => s + r.gzipKb, 0),
    chunks: rows.slice(0, 6),
  }
}

async function main(): Promise<void> {
  statSync(path.join(root, 'out', 'index.html')) // fail early if not built
  const server = spawn(process.execPath, ['scripts/serve-static.ts', 'out', String(PORT)], {
    cwd: root,
    stdio: 'ignore',
  })
  await new Promise((r) => setTimeout(r, 1500))
  const browser = await chromium.launch({
    executablePath: process.env['PW_CHROMIUM_PATH'] || undefined,
    headless: true,
    args: ['--no-sandbox', '--ignore-gpu-blocklist'],
  })
  const runs: Run[] = []
  let renderer = 'unknown'
  try {
    for (const vp of VIEWPORTS) {
      for (const quality of QUALITIES) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: 1,
          hasTouch: vp.touch,
          isMobile: vp.touch,
        })
        const page = await context.newPage()
        const t0 = Date.now()
        await page.goto(
          `http://127.0.0.1:${PORT}/?diag=1&quality=${quality}${layoutArg === 'candidate' ? '&layout=candidate' : ''}${surroundArg === 'candidate' ? '&surround=candidate' : ''}${standsArg ? `&stands=${standsArg}` : ''}`,
        )
        await page.waitForFunction(
          () => (window.__courtCrowd?.diagnostics().drawCalls ?? 0) > 0,
          null,
          {
            timeout: 120_000,
          },
        )
        const firstFrameMs = Date.now() - t0
        renderer = await page.evaluate(() => {
          const gl = document.createElement('canvas').getContext('webgl2')!
          const ext = gl.getExtension('WEBGL_debug_renderer_info')
          return String(
            ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          )
        })
        await page.waitForTimeout(1500)

        // Idle: with demand rendering a still scene must draw nothing.
        const idleStart = await page.evaluate(() => window.__courtCrowd!.diagnostics().frame)
        await page.waitForTimeout(3000)
        const idleEnd = await page.evaluate(() => window.__courtCrowd!.diagnostics().frame)

        // Moving: orbit continuously, count the frames the renderer manages to draw.
        const moving = await page.evaluate(async (durationMs) => {
          const api = window.__courtCrowd!
          const start = api.diagnostics().frame
          const t = performance.now()
          const timer = setInterval(() => api.viewport.orbitBy(0.05), 40)
          await new Promise((r) => setTimeout(r, durationMs))
          clearInterval(timer)
          const frames = api.diagnostics().frame - start
          return { frames, ms: performance.now() - t }
        }, seconds * 1000)

        const d = await page.evaluate(() => window.__courtCrowd!.diagnostics())
        const heap = await page.evaluate(() => {
          const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
          return m ? m.usedJSHeapSize / 1048576 : null
        })
        const marks = await page.evaluate(() =>
          Object.fromEntries(
            performance.getEntriesByType('measure').map((m) => [m.name, m.duration]),
          ),
        )
        runs.push({
          viewport: vp.name,
          quality,
          canvas: `${d.canvasWidth}x${d.canvasHeight}`,
          pixelRatio: d.pixelRatio,
          firstFrameMs,
          dataLoadMs: marks['cc:load-data'] ?? NaN,
          sceneBuildMs: marks['cc:build-scene'] ?? NaN,
          drawCalls: d.drawCalls,
          triangles: d.triangles,
          geometries: d.geometries,
          chairTriangles: d.scene.chairTriangles,
          liveSeatTriangles: d.liveSeatTriangles,
          idleFramesIn3s: idleEnd - idleStart,
          movingFrames: moving.frames,
          movingSeconds: moving.ms / 1000,
          movingFps: moving.frames / (moving.ms / 1000),
          avgFrameMs: moving.frames > 0 ? moving.ms / moving.frames : NaN,
          jsHeapMb: heap,
        })
        console.log(
          `${vp.name} / ${quality}: ${moving.frames} frames in ${(moving.ms / 1000).toFixed(1)} s`,
        )
        await context.close()
      }
    }
  } finally {
    await browser.close()
    server.kill()
  }
  const report = {
    note: 'SOFTWARE-RENDERED WebGL (no GPU). Use for relative comparison and regression checks only; real GPUs are much faster.',
    renderer,
    node: process.version,
    when: new Date().toISOString(),
    seconds,
    bundle: bundleSizes(),
    runs,
  }
  mkdirSync(path.dirname(outFile), { recursive: true })
  writeFileSync(outFile, JSON.stringify(report, null, 2))
  const f = (n: number, digits = 1): string => (Number.isFinite(n) ? n.toFixed(digits) : 'n/a')
  console.log(`\nRenderer: ${renderer}\n`)
  console.log(
    '| Viewport | Quality | Canvas | DPR | 1st frame (ms) | Data (ms) | Scene build (ms) | Draw calls | Triangles | Idle frames/3 s | Moving fps | ms/frame |',
  )
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const r of runs) {
    console.log(
      `| ${r.viewport} | ${r.quality} | ${r.canvas} | ${r.pixelRatio} | ${f(r.firstFrameMs, 0)} | ${f(r.dataLoadMs)} | ${f(r.sceneBuildMs)} | ${r.drawCalls} | ${r.triangles.toLocaleString('en-US')} | ${r.idleFramesIn3s} | ${f(r.movingFps)} | ${f(r.avgFrameMs, 0)} |`,
    )
  }
  const b = report.bundle
  console.log(
    `\nJS on disk: ${f(b.totalJsKb, 0)} KiB (${f(b.totalJsGzipKb, 0)} KiB gzip) across all chunks. Largest:`,
  )
  for (const c of b.chunks)
    console.log(`  ${c.file}: ${f(c.kb, 0)} KiB (${f(c.gzipKb, 0)} KiB gzip)`)
  console.log(`\nWrote ${path.relative(root, outFile)}`)
}

await main()
