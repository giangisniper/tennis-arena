/**
 * WebGL2 availability. Three.js (r163 and later) renders with WebGL2 only, so a browser that offers
 * just WebGL1, has hardware acceleration switched off, or blocks the context cannot show the 3D
 * arena; the page then falls back to the 2D information view instead of an empty canvas.
 */
export function isWebGL2Available(): boolean {
  try {
    if (typeof document === 'undefined') return false
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl) return false
    // Release the probe context immediately; browsers cap the number of live contexts.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
