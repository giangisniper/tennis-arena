import { defaultQuality, isQualityName, type QualityName } from '@/stadium3d/quality'
import { isWebGL2Available } from '@/stadium3d/viewport/webgl'
import type { CourtSurround } from '@/stadium3d/architecture'
import type { StandsVariant } from '@/venues/arthur-ashe/stands'
import { loadStadiumData, type LayoutVariant, type StadiumData } from './load-stadium-data'

/**
 * Browser-only facts the page needs, read through `useSyncExternalStore` (so server rendering and
 * hydration see `null` and the client then reads these once). Cached: both reads are stable for the
 * life of the page, and nothing here makes a network request.
 */
export interface ClientEnv {
  readonly webgl2: boolean
  /** Initial graphics quality: ?quality=, else low on small touch screens, else balanced. */
  readonly quality: QualityName
  /** ?diag=1 exposes renderer counters on window.__courtCrowd for benchmarks. */
  readonly diagnostics: boolean
  /** ?layout=candidate previews the rounded-octagon layout (never the default). */
  readonly variant: LayoutVariant
  /** ?surround=candidate previews the court-surround backdrops (never the default). */
  readonly surround: CourtSurround
  /** ?stands=A|B|C previews a raised end-stand design (implies the court surround). */
  readonly stands: StandsVariant | undefined
}

export type DataState =
  | { readonly status: 'ready'; readonly data: StadiumData }
  | { readonly status: 'error'; readonly message: string }

let env: ClientEnv | null = null
let data: DataState | null = null

export function readClientEnv(): ClientEnv {
  if (!env) {
    const params = new URLSearchParams(window.location.search)
    const requested = params.get('quality')
    env = {
      webgl2: isWebGL2Available(),
      quality: isQualityName(requested)
        ? requested
        : defaultQuality({
            coarsePointer: window.matchMedia('(pointer: coarse)').matches,
            viewportWidth: window.innerWidth,
          }),
      diagnostics: params.get('diag') === '1',
      variant: params.get('layout') === 'candidate' ? 'candidate' : 'approved',
      surround: params.get('surround') === 'candidate' ? 'candidate' : 'approved',
      stands: ((): StandsVariant | undefined => {
        const value = params.get('stands')?.toUpperCase()
        return value === 'A' || value === 'B' || value === 'C' ? value : undefined
      })(),
    }
  }
  return env
}

/** Loads (once) the M1 venue and demo occupancy; about 25 ms for 11,588 seats. */
export function readStadiumData(): DataState {
  if (!data) {
    try {
      performance.mark('cc:load-data:start')
      data = {
        status: 'ready',
        data: loadStadiumData(
          readClientEnv().variant,
          readClientEnv().surround,
          readClientEnv().stands,
        ),
      }
      performance.measure('cc:load-data', 'cc:load-data:start')
    } catch (error) {
      data = {
        status: 'error',
        message: error instanceof Error ? error.message : 'The venue data could not be loaded.',
      }
    }
  }
  return data
}

/** Nothing to subscribe to: the values above never change after the first read. */
export const subscribeNever = (): (() => void) => () => {}
export const serverSnapshot = (): null => null
