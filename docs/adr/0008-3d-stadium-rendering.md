# ADR 0008: 3D stadium rendering

Status: Accepted for M2 (pending founder review of the M2 pull request).

## Context

M2 turns the M1 seat engine into an interactive 3D stadium on a static, EUR 0, no-network site.
The scene must show 11,588 individually addressable seats, stay renderable on weak devices, keep
seat identity independent of rendering, and be replaceable by a Blender asset later
(`docs/venue-asset-spec.md`).

## Decisions

1. **Three.js with React Three Fiber 9.8.2 (stable), no `@react-three/drei`.** R3F v9 supports
   React 19; v10 is alpha and is not used. OrbitControls ships inside `three`. drei's helpers
   (environments, text, decoders) fetch assets from CDNs and are excluded by the no-network rule.
   Exact pins, because `three` is 0.x and breaks between minors.
2. **The scene is an imperative, disposable object graph** (`StadiumScene`), built and tested
   without WebGL. React Three Fiber supplies the canvas, render loop and sizing; camera, pointer
   and environment code live in plain classes (`CameraController`, `PointerPicker`,
   `ViewportHub`). This also satisfies the React Compiler lint rules the repo enforces.
3. **Seats are instanced chunks over shared buffers.** One chair geometry, one material, about 150
   `InstancedMesh` chunks of at most 512, each a contiguous range inside one section, with
   attributes as `subarray` views of venue-wide matrix and colour arrays. A render index
   (instance, chunk, layout index) is never an identity: the seat code is always derived from the
   layout, and the chunk plan can be regenerated without changing any code.
4. **Picking is analytic.** The ray is tested against one sphere per seat on the layout positions,
   and occlusion is one raycast against the few occluding architecture meshes. Per-instance
   raycasting would cost hundreds of thousands of triangle tests per pointer move.
5. **Chunk-level level of detail.** Far chunks swap to a 10-triangle wedge; only the geometry of
   a chunk changes. Added after a measurement showed the default view drew 487k triangles.
6. **Demand rendering and an adaptive pixel ratio** instead of a continuous loop; quality presets
   (High, Balanced, Low) trade chair detail, pixel ratio, shadows and antialiasing.
7. **Architecture is procedural and derived from the layout spec** by sweeping profiles along the
   layout's own plan curve, so it is concentric with the seats. A GLB later replaces
   `buildArchitecture()`'s output; seats, identities and occupancy do not change.
8. **The venue is regenerated in the browser, not shipped.** The M1 generator is deterministic and
   fast; the result is checked against the committed lock. The identity hash is a hard failure,
   the geometry hash a warning (it depends on `Math.sin/cos` rounding).
9. **Without WebGL 2 the page shows a 2D information view**, not an empty canvas.

## Consequences

- Positive: no asset, font or network dependency; small bundle for the shell (the 3D chunk loads
  lazily); the seat pipeline and scene are unit-tested in Node; identities cannot be affected by
  rendering changes.
- Negative: no text in 3D; the architecture is a stylised stand-in; chunk-level LOD can show a
  visible change at the threshold distance (mitigated by hysteresis); frame rates are measured only
  in software rendering until real devices are tried.
- Revisit when the Blender asset arrives (ADR 0002, ADR 0007) or if a real device needs a
  different LOD threshold.
