'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { COMMERCE_MODE } from '@/config/flags'
import type { CameraPresetName } from '@/stadium3d/camera-presets'
import type { ColorMode } from '@/stadium3d/palette'
import { QUALITY_PRESETS, type QualityName } from '@/stadium3d/quality'
import { countCategories, type SeatCategory } from '@/stadium3d/seat-colors'
import { describeSeat, findSeatIndexByCode, tooltipText } from '@/stadium3d/seat-info'
import type { StadiumViewportHandle, ViewportFailure } from '@/stadium3d/viewport/types'
import { CameraControls, ViewControls } from './components/Controls'
import { Legend } from './components/Legend'
import { Fallback2D, VenueSummary, ViewportMessage } from './components/Messages'
import { SeatLookup, SeatPanel } from './components/SeatPanel'
import { glass, number } from './components/ui'
import { readClientEnv, readStadiumData, serverSnapshot, subscribeNever } from './client-env'

// The 3D scene (three.js, React Three Fiber) is a separate chunk, loaded only in the browser.
const StadiumViewport = dynamic(() => import('@/stadium3d/viewport/StadiumViewport'), {
  ssr: false,
  loading: () => <ViewportMessage busy title="Preparing the arena…" />,
})

const FAILURE_TEXT: Record<ViewportFailure, string> = {
  unsupported: 'This browser cannot create a WebGL 2 graphics context.',
  'context-lost': 'The graphics context was lost, for example after a driver reset.',
  error: 'The 3D view stopped because of an unexpected error.',
}

declare global {
  interface Window {
    /** Present only with ?diag=1: renderer counters for benchmarks. */
    __courtCrowd?: {
      diagnostics: StadiumViewportHandle['diagnostics']
      viewport: StadiumViewportHandle
    }
  }
}

export function StadiumExperience() {
  // Client-only facts (WebGL support, URL options) and the venue data are read once through
  // useSyncExternalStore: null while rendering on the server and during hydration.
  const env = useSyncExternalStore(subscribeNever, readClientEnv, serverSnapshot)
  const load = useSyncExternalStore(subscribeNever, readStadiumData, serverSnapshot)
  const [failure, setFailure] = useState<ViewportFailure | null>(null)
  const [mode, setMode] = useState<ColorMode>('status')
  const [isolate, setIsolate] = useState<SeatCategory | null>(null)
  const [roofVisible, setRoofVisible] = useState(true)
  const [qualityChoice, setQualityChoice] = useState<QualityName | null>(null)
  const [selected, setSelected] = useState(-1)
  const viewport = useRef<StadiumViewportHandle | null>(null)
  const quality = qualityChoice ?? env?.quality ?? 'balanced'
  const diagnostics = env?.diagnostics ?? false

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setSelected(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const data = load?.status === 'ready' ? load.data : null
  const colorSource = useMemo(
    () =>
      data
        ? { seatCount: data.layout.seatCount, tier: data.layout.tier, statuses: data.statuses }
        : null,
    [data],
  )
  const counts = useMemo(
    () => (colorSource ? countCategories(colorSource, mode) : []),
    [colorSource, mode],
  )
  const info = useMemo(
    () => (data && selected >= 0 ? describeSeat(data, selected) : null),
    [data, selected],
  )

  const describeHover = useCallback(
    (index: number) => (data ? tooltipText(describeSeat(data, index)) : ''),
    [data],
  )
  const selectSeat = useCallback((index: number) => setSelected(index), [])
  const findSeat = useCallback(
    (code: string): boolean => {
      if (!data) return false
      const index = findSeatIndexByCode(data, code)
      if (index < 0) return false
      setSelected(index)
      viewport.current?.focusSeat(index)
      return true
    },
    [data],
  )
  const changeMode = useCallback((next: ColorMode) => {
    setMode(next)
    setIsolate(null)
  }, [])
  const onFailure = useCallback((reason: ViewportFailure) => setFailure(reason), [])
  const setViewport = useCallback(
    (handle: StadiumViewportHandle | null) => {
      viewport.current = handle
      if (handle && diagnostics) {
        window.__courtCrowd = { diagnostics: () => handle.diagnostics(), viewport: handle }
      }
    },
    [diagnostics],
  )

  const preset = (name: CameraPresetName): void => viewport.current?.setPreset(name)

  const showFallback = env?.webgl2 === false || failure !== null
  const fallbackReason = failure ? FAILURE_TEXT[failure] : FAILURE_TEXT.unsupported

  return (
    <div className="flex h-dvh min-h-[600px] flex-col bg-ink-950 text-fog-100">
      <header className="flex items-center justify-between gap-3 border-b border-ink-700 bg-ink-900 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="size-3.5 shrink-0 rounded-full bg-ball-400 shadow-[0_0_14px_2px_rgba(215,242,59,0.55)]"
          />
          <div className="min-w-0">
            <h1 className="text-base leading-tight font-semibold tracking-[0.14em] sm:text-lg">
              COURT CROWD
            </h1>
            <p className="truncate text-xs text-fog-400">
              {data ? data.venue.displayName : 'Arthur Ashe–inspired Digital Arena'}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {data ? (
            <p className="hidden text-xs text-fog-300 sm:block" aria-label="Seat statistics">
              <span className="font-semibold text-fog-100">
                {number.format(data.layout.seatCount)}
              </span>{' '}
              seats ·{' '}
              <span className="font-semibold text-fog-100">{data.layout.sections.length}</span>{' '}
              sections
            </p>
          ) : null}
          {data?.stands ? (
            <span className="rounded-md border border-vip-500/60 bg-vip-500/10 px-2 py-1 text-[11px] font-semibold tracking-wider text-vip-500">
              RAISED END STANDS {data.stands} (preview)
            </span>
          ) : data?.courtSurround === 'candidate' ? (
            <span className="rounded-md border border-vip-500/60 bg-vip-500/10 px-2 py-1 text-[11px] font-semibold tracking-wider text-vip-500">
              COURT SURROUND CANDIDATE (preview)
            </span>
          ) : null}
          {data?.variant === 'candidate' ? (
            <span className="rounded-md border border-vip-500/60 bg-vip-500/10 px-2 py-1 text-[11px] font-semibold tracking-wider text-vip-500">
              CANDIDATE LAYOUT (preview)
            </span>
          ) : null}
          <span className="rounded-md border border-ball-400/50 bg-ball-400/10 px-2 py-1 text-[11px] font-semibold tracking-wider text-ball-400">
            DEMO DATA
          </span>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2 lg:p-0">
          {data ? (
            <>
              <ViewControls
                className="order-1 lg:absolute lg:top-3 lg:left-3 lg:z-10"
                mode={mode}
                onMode={changeMode}
                roofVisible={roofVisible}
                onRoof={setRoofVisible}
                quality={quality}
                onQuality={setQualityChoice}
              />
              <div className="order-3 flex flex-col gap-2 lg:pointer-events-none lg:absolute lg:inset-x-3 lg:bottom-3 lg:z-10 lg:flex-col-reverse lg:items-center">
                <CameraControls
                  className="lg:pointer-events-auto"
                  onPreset={preset}
                  onZoom={(factor) => viewport.current?.zoomBy(factor)}
                  onRotate={(radians) => viewport.current?.orbitBy(radians)}
                />
                <Legend
                  className="lg:pointer-events-auto lg:max-w-full"
                  mode={mode}
                  counts={counts}
                  isolate={isolate}
                  onIsolate={setIsolate}
                />
              </div>
            </>
          ) : null}

          <div className="relative order-2 min-h-[300px] flex-1 overflow-hidden rounded-xl border border-ink-700 bg-ink-950 lg:absolute lg:inset-0 lg:min-h-0 lg:rounded-none lg:border-0">
            {load === null || env === null ? (
              <ViewportMessage busy title="Preparing the arena…" />
            ) : load.status === 'error' ? (
              <ViewportMessage title="The venue could not be loaded" detail={load.message} />
            ) : showFallback ? (
              <Fallback2D data={load.data} reason={fallbackReason} />
            ) : (
              <StadiumViewport
                ref={setViewport}
                data={load.data}
                quality={QUALITY_PRESETS[quality]}
                mode={mode}
                isolate={isolate}
                roofVisible={roofVisible}
                selectedSeat={selected}
                onSelectSeat={selectSeat}
                describeHover={describeHover}
                onFailure={onFailure}
              />
            )}
            <SeatPanel
              info={info}
              placement="sheet"
              onClose={() => setSelected(-1)}
              onFind={findSeat}
            />
            <p
              className={`${glass} pointer-events-none absolute top-2 right-2 hidden px-2 py-1 text-[11px] font-semibold tracking-wider text-ball-400 sm:block lg:top-3 lg:right-3`}
            >
              DEMO DATA · fictional occupancy
            </p>
          </div>

          {data ? (
            <details className="order-5 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2 lg:hidden">
              <summary className="cursor-pointer text-xs font-medium text-fog-300">
                Find a seat by code
              </summary>
              <SeatLookup className="pt-2" onFind={findSeat} />
            </details>
          ) : null}
        </div>

        <SeatPanel
          info={info}
          placement="aside"
          onClose={() => setSelected(-1)}
          onFind={findSeat}
          summary={data ? <VenueSummary data={data} /> : null}
        />
      </main>

      <footer className="flex flex-col gap-1 border-t border-ink-700 bg-ink-900 px-3 py-1.5 text-[11px] leading-snug text-fog-400 sm:px-4 sm:py-2 sm:text-xs lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <p role="note">
          Unofficial concept. Not affiliated with, endorsed by or connected to any tennis
          tournament, venue or governing body. No prizes, seats or rewards are offered at this
          stage, and all data shown anywhere in this build is demo data.
        </p>
        <dl aria-label="Build status" className="flex shrink-0 flex-wrap gap-x-4 gap-y-0.5">
          <div className="flex gap-1.5">
            <dt>Commerce</dt>
            <dd className="font-medium text-fog-300">
              {COMMERCE_MODE === 'off' ? 'Disabled' : 'Unexpected state'}
            </dd>
          </div>
          <div className="flex gap-1.5">
            <dt>Data</dt>
            <dd className="font-medium text-fog-300">Demo only</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>Build</dt>
            <dd className="font-medium text-fog-300">Private development</dd>
          </div>
        </dl>
      </footer>
    </div>
  )
}
