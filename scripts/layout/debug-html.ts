import { inventoryFromCode, statusFromCode, tierFromCode } from '../../src/domain/seats/enums.ts'
import type { SeatLayout } from '../../src/domain/seats/layout.ts'
import { seatCodeAt } from '../../src/domain/seats/layout.ts'
import type { OccupancySnapshot } from '../../src/domain/seats/occupancy.ts'
import type { DemoHolder } from '../../src/domain/seats/demo-occupancy.ts'

/**
 * Self-contained HTML inspector for a layout: three SVG colourings (tier / status / zone), pan and
 * zoom, layer toggles and a hover read-out with the seat code, tier, inventory, status and demo
 * holder. No external requests, no dependencies: open the file directly in a browser.
 */
export interface DebugHtmlInput {
  readonly layout: SeatLayout
  readonly occupancy: OccupancySnapshot
  readonly holders: readonly DemoHolder[]
  readonly svgs: { readonly tier: string; readonly status: string; readonly zone: string }
  readonly title: string
  readonly summary: string
}

function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
}

export function renderDebugHtml(input: DebugHtmlInput): string {
  const { layout, occupancy, holders, svgs } = input
  const n = layout.seatCount
  const x: number[] = []
  const z: number[] = []
  const y: number[] = []
  const tier: number[] = []
  const inv: number[] = []
  const status: number[] = []
  const codes: string[] = []
  for (let i = 0; i < n; i++) {
    x.push(layout.positionsMm[i * 3]! / 1000)
    y.push(layout.positionsMm[i * 3 + 1]! / 1000)
    z.push(layout.positionsMm[i * 3 + 2]! / 1000)
    tier.push(layout.tier[i]!)
    inv.push(layout.inventory[i]!)
    status.push(occupancy.statuses[i]!)
    codes.push(seatCodeAt(layout, i))
  }
  const holderByCode: Record<string, string> = {}
  for (const holder of holders) holderByCode[holder.seatCode] = holder.nickname
  const sectionOf = layout.sectionIndex
  const data = {
    x,
    y,
    z,
    tier,
    inv,
    status,
    codes,
    section: Array.from(sectionOf),
    sections: layout.sections.map((s) => ({
      code: s.code,
      name: s.name,
      zone: s.zone,
      stand: s.stand,
    })),
    tiers: Array.from({ length: 6 }, (_, i) => tierFromCode(i)),
    inventories: Array.from({ length: 5 }, (_, i) => inventoryFromCode(i)),
    statuses: Array.from({ length: 6 }, (_, i) => statusFromCode(i)),
    holders: holderByCode,
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${input.title}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #070b14; color: #e8edf7; font: 14px/1.4 ui-sans-serif, system-ui, sans-serif; display: grid; grid-template-rows: auto 1fr; height: 100dvh; }
  header { padding: 10px 14px; border-bottom: 1px solid #1a2542; display: flex; flex-wrap: wrap; gap: 14px; align-items: center; }
  header h1 { font-size: 15px; margin: 0; font-weight: 650; }
  header .sum { color: #9aa8c4; font-size: 12px; }
  .group { display: flex; gap: 6px; align-items: center; }
  button, label.t { background: #111a2e; color: #e8edf7; border: 1px solid #1a2542; border-radius: 8px; padding: 5px 10px; font: inherit; cursor: pointer; }
  button[aria-pressed="true"] { background: #1f6fe0; border-color: #4b8df0; }
  main { display: grid; grid-template-columns: 1fr 300px; min-height: 0; }
  #stage { position: relative; overflow: hidden; cursor: grab; touch-action: none; }
  #stage svg { position: absolute; inset: 0; width: 100%; height: 100%; display: none; }
  #stage svg.on { display: block; }
  aside { border-left: 1px solid #1a2542; padding: 12px 14px; overflow: auto; background: #0b1220; }
  aside h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #9aa8c4; margin: 14px 0 6px; }
  aside h2:first-child { margin-top: 0; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; margin: 0; }
  dt { color: #9aa8c4; }
  dd { margin: 0; word-break: break-word; }
  .hint { color: #9aa8c4; font-size: 12px; }
  .demo { color: #d7f23b; font-weight: 600; }
</style>
</head>
<body>
<header>
  <h1>${input.title}</h1>
  <span class="sum">${input.summary}</span>
  <div class="group" role="group" aria-label="Colour by">
    <button data-mode="tier" aria-pressed="true">Tier</button>
    <button data-mode="status" aria-pressed="false">Status (demo)</button>
    <button data-mode="zone" aria-pressed="false">Zone</button>
  </div>
  <div class="group" role="group" aria-label="Layers">
    <label class="t"><input type="checkbox" data-layer="outlines" checked> Section outlines</label>
    <label class="t"><input type="checkbox" data-layer="labels" checked> Labels</label>
    <label class="t"><input type="checkbox" data-layer="court" checked> Court</label>
    <button id="reset">Reset view</button>
  </div>
</header>
<main>
  <div id="stage">
    ${embed('tier', svgs.tier, true)}
    ${embed('status', svgs.status, false)}
    ${embed('zone', svgs.zone, false)}
  </div>
  <aside>
    <h2>Hover a seat</h2>
    <dl id="info"><dt>Seat</dt><dd class="hint">Move the pointer over the plan.</dd></dl>
    <h2>Controls</h2>
    <p class="hint">Scroll to zoom, drag to pan. North is up, east is right. Coordinates are metres from the court centre.</p>
    <h2>Notice</h2>
    <p class="hint">Virtual community seats of an original design, not the seating of any real stadium. Status view shows <span class="demo">DEMO DATA</span> with fictional holders only.</p>
  </aside>
</main>
<script>
const D = ${safeJson(data)};
const VENUE = ${safeJson(layout.venueCode)};
const stage = document.getElementById('stage');
const svgs = [...stage.querySelectorAll('svg')];
const info = document.getElementById('info');
const home = svgs[0].getAttribute('viewBox').split(' ').map(Number);
let view = home.slice();
const apply = () => svgs.forEach(s => s.setAttribute('viewBox', view.join(' ')));
const active = () => stage.querySelector('svg.on');
apply();

document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-mode]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
  svgs.forEach(s => s.classList.toggle('on', s.dataset.svg === b.dataset.mode));
}));
document.querySelectorAll('[data-layer]').forEach(c => c.addEventListener('change', () => {
  svgs.forEach(s => { const g = s.querySelector('#' + c.dataset.layer); if (g) g.style.display = c.checked ? '' : 'none'; });
}));
document.getElementById('reset').addEventListener('click', () => { view = home.slice(); apply(); });

const toWorld = (e) => {
  const s = active(); const p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(s.getScreenCTM().inverse()); return [q.x, q.y];
};
stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const [wx, wz] = toWorld(e); const k = Math.exp(e.deltaY * 0.0015);
  view = [wx - (wx - view[0]) * k, wz - (wz - view[1]) * k, view[2] * k, view[3] * k]; apply();
}, { passive: false });
let drag = null;
stage.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, v: view.slice() }; stage.setPointerCapture(e.pointerId); stage.style.cursor = 'grabbing'; });
stage.addEventListener('pointerup', () => { drag = null; stage.style.cursor = 'grab'; });
let pending = false;
stage.addEventListener('pointermove', (e) => {
  if (drag) {
    const s = active(); const r = s.getBoundingClientRect(); const scale = Math.max(drag.v[2] / r.width, drag.v[3] / r.height);
    view = [drag.v[0] - (e.clientX - drag.x) * scale, drag.v[1] - (e.clientY - drag.y) * scale, drag.v[2], drag.v[3]]; apply(); return;
  }
  if (pending) return; pending = true;
  requestAnimationFrame(() => { pending = false; hover(e); });
});
const rowLabel = (r) => r < 26 ? String.fromCharCode(65 + r) : String.fromCharCode(65 + Math.floor((r - 26) / 26)) + String.fromCharCode(65 + (r - 26) % 26);
function hover(e) {
  const [wx, wz] = toWorld(e); let best = -1, bd = 1.2 * 1.2;
  for (let i = 0; i < D.x.length; i++) { const dx = D.x[i] - wx, dz = D.z[i] - wz, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
  if (best < 0) { info.innerHTML = '<dt>Seat</dt><dd class="hint">No seat under the pointer.</dd>'; return; }
  const sec = D.sections[D.section[best]]; const code = D.codes[best]; const holder = D.holders[code];
  const st = D.statuses[D.status[best]];
  info.innerHTML = '<dt>Seat code</dt><dd><b>' + code + '</b></dd><dt>Section</dt><dd>' + sec.code + ' · ' + sec.name + '</dd><dt>Zone / stand</dt><dd>' + sec.zone + ' · ' + sec.stand + '</dd><dt>Tier</dt><dd>' + D.tiers[D.tier[best]] + '</dd><dt>Inventory</dt><dd>' + D.inventories[D.inv[best]] + '</dd><dt>Status</dt><dd>' + st + ' <span class="demo">(demo)</span></dd>' + (holder ? '<dt>Holder</dt><dd>' + holder + ' <span class="demo">(fictional)</span></dd>' : '') + '<dt>Position</dt><dd>x ' + D.x[best].toFixed(2) + ' · y ' + D.y[best].toFixed(2) + ' · z ' + D.z[best].toFixed(2) + ' m</dd>';
}
</script>
</body>
</html>
`
}

/** Re-wraps a standalone SVG as an inline <svg> whose size is controlled by the page's CSS. */
function embed(name: string, svg: string, on: boolean): string {
  const open = svg.indexOf('>')
  const viewBox = /viewBox="([^"]+)"/.exec(svg.slice(0, open))?.[1] ?? '0 0 100 100'
  const inner = svg.slice(open + 1, svg.lastIndexOf('</svg>'))
  return `<svg data-svg="${name}"${on ? ' class="on"' : ''} viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`
}
