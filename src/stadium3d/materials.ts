import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, type Material } from 'three'
import type { MaterialKey } from './architecture'
import { SCENE_HEX } from './palette'

/**
 * Materials of the architecture. All use flat shading (faces are crisp, no normal buffers needed)
 * and render both sides, so a profile swept in either direction can never come out invisible.
 * "Neon" materials are unlit (MeshBasicMaterial), scaled above 1 so they read as emitters without
 * any bloom pass.
 */
function lit(hex: string, roughness = 0.9, metalness = 0.02): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(hex),
    roughness,
    metalness,
    flatShading: true,
    side: DoubleSide,
  })
}

/** Neutral, lightly self-lit placeholder panel (visible at night, carries no brand colour). */
function panel(hex: string, glowHex: string): MeshStandardMaterial {
  const m = lit(hex, 0.55, 0.05)
  m.emissive = new Color(glowHex)
  m.emissiveIntensity = 1
  return m
}

function glow(hex: string, strength: number): MeshBasicMaterial {
  const color = new Color(hex).multiplyScalar(strength)
  return new MeshBasicMaterial({ color, side: DoubleSide })
}

export function createArchitectureMaterials(): Record<MaterialKey, Material> {
  const courtSurface = lit(SCENE_HEX.courtSurface, 0.55, 0.04)
  courtSurface.polygonOffset = true
  courtSurface.polygonOffsetFactor = -1
  courtSurface.polygonOffsetUnits = -1
  const courtLine = glow(SCENE_HEX.courtLine, 0.95)
  courtLine.polygonOffset = true
  courtLine.polygonOffsetFactor = -3
  courtLine.polygonOffsetUnits = -3
  const aisle = lit(SCENE_HEX.aisle)
  aisle.polygonOffset = true
  aisle.polygonOffsetFactor = -2
  aisle.polygonOffsetUnits = -2

  return {
    courtSurface,
    courtApron: lit(SCENE_HEX.courtApron, 0.7),
    courtRunoff: lit(SCENE_HEX.courtRunoff, 0.7),
    courtLine,
    net: lit(SCENE_HEX.net, 1),
    netTape: glow(SCENE_HEX.netTape, 0.9),
    ledBoard: lit(SCENE_HEX.ledBoard, 0.5, 0.1),
    tread: lit(SCENE_HEX.tread),
    riser: lit(SCENE_HEX.riser),
    aisle,
    deck: lit(SCENE_HEX.deck),
    wall: lit(SCENE_HEX.wall),
    structure: lit(SCENE_HEX.structure, 0.6, 0.1),
    shell: lit(SCENE_HEX.shell, 0.7, 0.12),
    shellRib: lit(SCENE_HEX.shellRib, 0.6, 0.15),
    steel: lit(SCENE_HEX.steel, 0.45, 0.65),
    rail: lit(SCENE_HEX.rail, 0.4, 0.6),
    neon: glow(SCENE_HEX.neon, 1.5),
    trimVip: glow(SCENE_HEX.vip, 1.4),
    trimSponsor: glow(SCENE_HEX.sponsor, 1.4),
    portalGlow: glow(SCENE_HEX.portalGlow, 1.0),
    light: glow(SCENE_HEX.light, 2.2),
    ground: lit(SCENE_HEX.ground, 1),
    adLedFace: panel(SCENE_HEX.adLed, SCENE_HEX.adLedGlow),
    adBillboardFace: panel(SCENE_HEX.adBillboard, SCENE_HEX.adBillboardGlow),
    adFrame: lit(SCENE_HEX.adFrame, 0.5, 0.3),
    adBackdropFace: panel(SCENE_HEX.adBackdrop, SCENE_HEX.adBackdropGlow),
    surroundWall: lit(SCENE_HEX.surroundWall, 0.8, 0.08),
    surroundTrim: lit(SCENE_HEX.surroundTrim, 0.5, 0.35),
  }
}

/** Material shared by every chair. The per-instance colour is the seat's status or tier colour. */
export function createSeatMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color('#ffffff'),
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
    flatShading: true,
  })
}
