import { CAMERA_PRESET_LABELS, type CameraPresetName } from '@/stadium3d/camera-presets'
import type { ColorMode } from '@/stadium3d/palette'
import {
  QUALITY_ORDER,
  QUALITY_PRESETS,
  isQualityName,
  type QualityName,
} from '@/stadium3d/quality'
import { ResetIcon, RotateLeftIcon, RotateRightIcon, ZoomInIcon, ZoomOutIcon } from './icons'
import { button, glass } from './ui'

/** Colour mode, roof toggle and graphics quality. */
export function ViewControls({
  mode,
  onMode,
  roofVisible,
  onRoof,
  quality,
  onQuality,
  className = '',
}: {
  mode: ColorMode
  onMode: (mode: ColorMode) => void
  roofVisible: boolean
  onRoof: (visible: boolean) => void
  quality: QualityName
  onQuality: (quality: QualityName) => void
  className?: string
}) {
  return (
    <section
      aria-label="View options"
      className={`${glass} flex flex-wrap items-center gap-2 p-1.5 ${className}`}
    >
      <div role="group" aria-label="Colour seats by" className="flex items-center gap-1">
        <span className="px-1.5 text-xs text-fog-400 max-sm:sr-only">Colour by</span>
        {(['status', 'tier'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => onMode(value)}
            className={button}
          >
            {value === 'status' ? 'Status' : 'Tier'}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={roofVisible}
        onClick={() => onRoof(!roofVisible)}
        className={button}
      >
        Roof {roofVisible ? 'on' : 'off'}
      </button>
      <label className="flex items-center gap-1.5 text-xs text-fog-400">
        <span className="max-sm:sr-only">Quality</span>
        <select
          value={quality}
          onChange={(event) => {
            const value = event.target.value
            if (isQualityName(value)) onQuality(value)
          }}
          className="h-10 rounded-lg border border-ink-700 bg-ink-800/90 px-2 text-xs text-fog-100 focus-visible:outline-2 focus-visible:outline-neon-400 lg:h-9"
        >
          {QUALITY_ORDER.map((name) => (
            <option key={name} value={name}>
              {QUALITY_PRESETS[name].label}
            </option>
          ))}
        </select>
      </label>
    </section>
  )
}

/** Camera presets, rotate, zoom and reset. */
export function CameraControls({
  onPreset,
  onZoom,
  onRotate,
  className = '',
}: {
  onPreset: (preset: CameraPresetName) => void
  onZoom: (factor: number) => void
  onRotate: (radians: number) => void
  className?: string
}) {
  const compact = `${button} max-sm:px-2`
  const presets: readonly { name: CameraPresetName; short: string; aria: string }[] = [
    { name: 'overview', short: 'Overview', aria: 'Overview' },
    { name: 'top', short: 'Top', aria: 'Top-down view' },
    { name: 'court', short: 'Court', aria: 'Court view' },
  ]
  return (
    <section
      aria-label="Camera controls"
      className={`${glass} flex flex-wrap items-center justify-center gap-1 p-1 sm:p-1.5 ${className}`}
    >
      <button
        type="button"
        className={compact}
        aria-label="Reset view"
        onClick={() => onPreset('threeQuarter')}
      >
        <ResetIcon />
        <span className="sm:hidden">Reset</span>
        <span className="max-sm:hidden">Reset view</span>
      </button>
      {presets.map((preset) => (
        <button
          key={preset.name}
          type="button"
          className={compact}
          aria-label={preset.aria}
          onClick={() => onPreset(preset.name)}
        >
          <span className="sm:hidden">{preset.short}</span>
          <span className="max-sm:hidden">{CAMERA_PRESET_LABELS[preset.name]}</span>
        </button>
      ))}
      <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-ink-700 sm:block" />
      <button
        type="button"
        className={`${button} max-sm:hidden`}
        aria-label="Rotate left"
        onClick={() => onRotate(Math.PI / 6)}
      >
        <RotateLeftIcon />
      </button>
      <button
        type="button"
        className={`${button} max-sm:hidden`}
        aria-label="Rotate right"
        onClick={() => onRotate(-Math.PI / 6)}
      >
        <RotateRightIcon />
      </button>
      <button type="button" className={compact} aria-label="Zoom out" onClick={() => onZoom(1.3)}>
        <ZoomOutIcon />
      </button>
      <button
        type="button"
        className={compact}
        aria-label="Zoom in"
        onClick={() => onZoom(1 / 1.3)}
      >
        <ZoomInIcon />
      </button>
    </section>
  )
}
