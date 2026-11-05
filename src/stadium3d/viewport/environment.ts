import { Color, FogExp2, type Scene } from 'three'
import type { QualityPreset } from '../quality'
import { StadiumScene, type StadiumSceneData } from '../stadium-scene'
import { SCENE_HEX } from '../palette'

export interface MountedStadium {
  readonly stadium: StadiumScene
  /** Removes the venue from the R3F scene and releases all of its GPU resources. */
  readonly dispose: () => void
}

/**
 * Builds the venue and adds it to the R3F scene with its night background and fog. The HUD's state
 * (colour mode, roof, selection) is applied afterwards by the viewport's effects. Imperative on
 * purpose: StadiumScene owns the scene graph and React only decides when to create and dispose it.
 */
export function mountStadium(
  scene: Scene,
  data: StadiumSceneData,
  quality: QualityPreset,
  invalidate: () => void,
): MountedStadium {
  performance.mark('cc:build-scene:start')
  const stadium = new StadiumScene(data, quality)
  performance.measure('cc:build-scene', 'cc:build-scene:start')
  stadium.requestRender = invalidate
  const previousBackground = scene.background
  const previousFog = scene.fog
  scene.background = new Color(SCENE_HEX.background)
  scene.fog = new FogExp2(SCENE_HEX.fog, 0.0028)
  scene.add(stadium.root)
  invalidate()
  return {
    stadium,
    dispose() {
      scene.remove(stadium.root)
      scene.background = previousBackground
      scene.fog = previousFog
      stadium.dispose()
    },
  }
}

const CANVAS_LABEL =
  '3D view of the arena. Drag to orbit, scroll or pinch to zoom, click a seat for details. Seat details are also listed beside the view.'

/** Makes the canvas keyboard-focusable and labelled, and reports a lost graphics context. */
export function prepareCanvas(element: HTMLCanvasElement, onContextLost: () => void): () => void {
  element.tabIndex = 0
  element.setAttribute('role', 'img')
  element.setAttribute('aria-label', CANVAS_LABEL)
  const lost = (event: Event): void => {
    event.preventDefault()
    onContextLost()
  }
  element.addEventListener('webglcontextlost', lost)
  return () => element.removeEventListener('webglcontextlost', lost)
}
