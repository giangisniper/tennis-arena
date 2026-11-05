'use client'

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Component,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { PerspectiveCamera } from 'three'
import { CAMERA_FOV_DEG } from '../camera-presets'
import { CameraController } from './camera-controller'
import { ViewportHub } from './hub'
import { mountStadium, prepareCanvas } from './environment'
import { PointerPicker } from './pointer-picker'
import type { StadiumViewportHandle, StadiumViewportProps, ViewportFailure } from './types'

type BridgeProps = Pick<
  StadiumViewportProps,
  'data' | 'quality' | 'mode' | 'isolate' | 'roofVisible' | 'selectedSeat'
>

/** Builds the venue inside the R3F scene and keeps it in sync with the HUD's state. */
function SceneBridge({
  hub,
  data,
  quality,
  mode,
  isolate,
  roofVisible,
  selectedSeat,
}: BridgeProps & { hub: ViewportHub }) {
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)

  // Created in an effect (never in render) so React StrictMode's mount/unmount/mount cycle cannot
  // reuse a scene that the first cleanup already disposed.
  useEffect(() => {
    const mounted = mountStadium(scene, data, quality, invalidate)
    hub.attachStadium(mounted.stadium)
    hub.props?.onReady?.()
    return () => {
      hub.attachStadium(null)
      mounted.dispose()
    }
  }, [scene, invalidate, hub, data, quality])

  // The state effects also depend on data and quality so they re-apply to a re-created scene
  // (effects run in declaration order, so the scene exists by then).
  useEffect(() => {
    hub.stadium?.setColorMode(mode, isolate)
  }, [hub, mode, isolate, data, quality])
  useEffect(() => {
    hub.stadium?.setRoofVisible(roofVisible)
  }, [hub, roofVisible, data, quality])
  useEffect(() => {
    hub.stadium?.setSelected(selectedSeat)
  }, [hub, selectedSeat, data, quality])
  return null
}

/** Camera controller, pointer picking and canvas set-up, created and disposed with the canvas. */
function Interaction({
  hub,
  data,
  quality,
}: { hub: ViewportHub } & Pick<StadiumViewportProps, 'data' | 'quality'>) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const setDpr = useThree((s) => s.setDpr)
  const sizeRef = useRef(size)
  useEffect(() => {
    sizeRef.current = size
  }, [size])

  useEffect(() => {
    const element = gl.domElement
    hub.attachRenderer(gl)
    const releaseCanvas = prepareCanvas(element, () => hub.props?.onFailure?.('context-lost'))
    const controller = new CameraController({
      camera: camera as PerspectiveCamera,
      element,
      quality,
      seatPositionsMm: data.layout.positionsMm,
      invalidate,
      setDpr,
      getSize: () => sizeRef.current,
      getStadium: () => hub.stadium,
    })
    const picker = new PointerPicker({
      camera: camera as PerspectiveCamera,
      element,
      tooltip: () => hub.tooltip,
      getStadium: () => hub.stadium,
      describeHover: (index) => hub.props?.describeHover(index) ?? '',
      onSelectSeat: (index) => hub.props?.onSelectSeat(index),
    })
    hub.attachCamera(controller)
    return () => {
      hub.attachCamera(null)
      hub.attachRenderer(null)
      picker.dispose()
      controller.dispose()
      releaseCanvas()
    }
  }, [camera, gl, invalidate, setDpr, hub, data, quality])

  useFrame(() => hub.camera?.frame())
  return null
}

class ViewportErrorBoundary extends Component<
  { children: ReactNode; onError: (reason: ViewportFailure) => void },
  { failed: boolean }
> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(): void {
    this.props.onError('error')
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * The 3D arena. Renders only when something changes (frameloop "demand"), lowers the pixel ratio
 * while the camera moves, and releases every GPU resource on unmount.
 */
export default function StadiumViewport(props: StadiumViewportProps) {
  const { quality, onFailure, ref } = props
  const [hub] = useState(() => new ViewportHub())
  const tooltipRef = useCallback((element: HTMLDivElement | null) => hub.setTooltip(element), [hub])

  // Latest props for event handlers and imperative code (read in effects and handlers only).
  useEffect(() => {
    hub.update(props)
  })

  useImperativeHandle(
    ref,
    (): StadiumViewportHandle => ({
      setPreset: (name) => hub.camera?.setPreset(name),
      zoomBy: (factor) => hub.camera?.zoomBy(factor),
      orbitBy: (angle) => hub.camera?.orbitBy(angle),
      focusSeat: (index) => hub.camera?.focusSeat(index),
      setPose: (position, target) => hub.camera?.setPose(position, target),
      diagnostics: () => hub.diagnostics(),
    }),
    [hub],
  )

  return (
    <div className="relative h-full w-full overflow-hidden">
      <ViewportErrorBoundary onError={(reason) => onFailure?.(reason)}>
        <Canvas
          key={quality.name}
          frameloop="demand"
          dpr={[1, quality.dprMax]}
          shadows={quality.shadows}
          gl={{
            antialias: quality.antialias,
            alpha: false,
            stencil: false,
            powerPreference: 'high-performance',
          }}
          camera={{ fov: CAMERA_FOV_DEG, near: 0.5, far: 1200, position: [-90, 80, 100] }}
        >
          <SceneBridge
            hub={hub}
            data={props.data}
            quality={quality}
            mode={props.mode}
            isolate={props.isolate}
            roofVisible={props.roofVisible}
            selectedSeat={props.selectedSeat}
          />
          <Interaction hub={hub} data={props.data} quality={quality} />
        </Canvas>
      </ViewportErrorBoundary>
      <div
        ref={tooltipRef}
        hidden
        role="tooltip"
        className="pointer-events-none absolute top-0 left-0 z-10 max-w-[18rem] rounded-md border border-ink-700 bg-ink-950/95 px-2.5 py-1.5 text-xs whitespace-nowrap text-fog-100 shadow-lg"
      />
    </div>
  )
}
