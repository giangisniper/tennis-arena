import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { decodeSeatLayout, serializeSeatLayout } from '../../src/domain/seats/layout-binary.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import {
  ASHE_VARIANTS,
  createArthurAsheVariant,
  type AsheVariantName,
} from '../../src/venues/arthur-ashe/variants.ts'

/**
 * Generation, encoding, decoding and validation benchmark for the three seat-count tiers.
 * Run with `pnpm layout:bench` (uses --expose-gc for steadier memory readings).
 */
export interface BenchRow {
  readonly variant: AsheVariantName
  readonly label: string
  readonly seats: number
  readonly sections: number
  readonly generateMs: number
  readonly encodeMs: number
  readonly decodeMs: number
  readonly analyzeMs: number
  readonly analyzeWithIdsMs: number
  readonly binaryBytes: number
  readonly bytesPerSeat: number
  readonly heapDeltaMb: number | null
  readonly arrayBuffersMb: number
  readonly ok: boolean
  readonly minNeighbourM: number
}

const median = (values: number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

function time<T>(fn: () => T): [T, number] {
  const start = performance.now()
  const result = fn()
  return [result, performance.now() - start]
}

function gc(): void {
  const maybe = (globalThis as { gc?: () => void }).gc
  if (maybe) maybe()
}

export function runBenchmark(repeats = 5): BenchRow[] {
  const rows: BenchRow[] = []
  for (const variant of Object.keys(ASHE_VARIANTS) as AsheVariantName[]) {
    const { venue, spec } = createArthurAsheVariant(variant)
    const generateTimes: number[] = []
    for (let i = 0; i < repeats; i++)
      generateTimes.push(time(() => generateSeatLayout({ venue, spec }))[1])

    gc()
    const before = process.memoryUsage()
    const layout = generateSeatLayout({ venue, spec })
    gc()
    const after = process.memoryUsage()
    const hasGc = typeof (globalThis as { gc?: unknown }).gc === 'function'

    const encodeTimes: number[] = []
    let bytes = serializeSeatLayout(layout)
    for (let i = 0; i < repeats; i++) {
      const [out, ms] = time(() => serializeSeatLayout(layout))
      bytes = out
      encodeTimes.push(ms)
    }
    const decodeTimes: number[] = []
    for (let i = 0; i < repeats; i++) decodeTimes.push(time(() => decodeSeatLayout(bytes))[1])

    const [report, analyzeMs] = time(() => analyzeLayout(layout, { court: venue.court }))
    const [, analyzeWithIdsMs] = time(() =>
      analyzeLayout(layout, { court: venue.court, verifyIds: true }),
    )

    rows.push({
      variant,
      label: ASHE_VARIANTS[variant].label,
      seats: layout.seatCount,
      sections: layout.sections.length,
      generateMs: median(generateTimes),
      encodeMs: median(encodeTimes),
      decodeMs: median(decodeTimes),
      analyzeMs,
      analyzeWithIdsMs,
      binaryBytes: bytes.length,
      bytesPerSeat: bytes.length / layout.seatCount,
      heapDeltaMb: hasGc ? (after.heapUsed - before.heapUsed) / 1_048_576 : null,
      arrayBuffersMb: (after.arrayBuffers - before.arrayBuffers) / 1_048_576,
      ok: report.ok,
      minNeighbourM: report.overlaps.minNeighbourM,
    })
  }
  return rows
}

export function formatBenchmark(rows: readonly BenchRow[]): string {
  const f = (n: number, d = 1) => n.toFixed(d)
  const header =
    '| Variant | Seats | Sections | Generate | Encode | Decode | Analyze | Analyze + UUIDs | Binary size | B/seat | Heap Δ | ArrayBuffers Δ | Valid |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |'
  const lines = rows.map(
    (r) =>
      `| ${r.label} | ${r.seats.toLocaleString('en-US')} | ${r.sections} | ${f(r.generateMs)} ms | ${f(r.encodeMs)} ms | ${f(r.decodeMs)} ms | ${f(r.analyzeMs)} ms | ${f(r.analyzeWithIdsMs)} ms | ${f(r.binaryBytes / 1024)} KiB | ${f(r.bytesPerSeat)} | ${r.heapDeltaMb === null ? 'n/a' : f(r.heapDeltaMb) + ' MiB'} | ${f(r.arrayBuffersMb)} MiB | ${r.ok ? 'yes' : 'NO'} |`,
  )
  return [header, ...lines].join('\n')
}
