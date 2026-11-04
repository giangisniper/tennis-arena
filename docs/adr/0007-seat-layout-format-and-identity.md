# ADR 0007: Seat layout format and identity re-anchoring

Status: Accepted (2026-11-04), implemented in M1.

## Context

ADR 0002 decided that seat identity, static layout and dynamic state are separate, and that a
procedural prototype stadium can later be replaced by a Blender model without changing any seat's
identity. M1 had to turn that into concrete formats and rules for about 11,500 seats today and 50,000 as
a stress target, deterministically, with no paid tools and no dependency on a rendering library.

## Decision

1. **Identity is `(venue id, seat code)`.** Seat ids are deterministic UUIDs derived from them with
   SHA-256. The code is a logical address (section, row, number), independent of coordinates,
   generator order and render index. Fixed seat-number width keeps codes independent of row length.
2. **Layout is a versioned, chunked binary file** ("CCSL" v1.0) of quantized integers (millimetres,
   1/65536 turn), columnar and 4-byte aligned for zero-copy loading, ending with a SHA-256 over all
   preceding bytes (the layout hash). Format major/minor and the venue's `layoutVersion` are separate
   counters. Unknown minor versions and chunks are accepted; unknown majors are rejected.
3. **Two hashes**: the layout hash (everything) and the identity hash (the set of seat codes only).
   Geometry changes the first and never the second.
4. **Re-anchoring**: regenerating with a published layout as `identityFrom` freezes per-row seat counts
   and classification and recomputes only positions. It fails rather than overlap seats, and refuses
   to drop sections or rows unless explicitly allowed.
5. **Occupancy is a separate snapshot** ("CCOS" v1.0), one status byte per seat, bound to one layout
   hash and flagged when it is demo data. Ownership is an append-only event history; M1 defines only
   its shape and invariants.
6. **Generation is deterministic**: no randomness, no clock, integer-quantized output, and a golden
   lock file in the repository makes any change to geometry or identity a deliberate, reviewed event.
7. **The engine is platform-neutral pure TypeScript** (no Node, DOM, React or Three.js), so the same
   code runs in the generator, the tests and the browser. Its only runtime dependency is zod, for
   validation of configuration and file metadata.
8. **Plan geometry**: closed convex curves (rounded rectangle, superellipse) with rows as exact
   parallel offsets, uniform seat spacing along each row, and sections as angular spans so they align
   across bowls.

## Consequences

- A change of 3D model, row geometry or sampling resolution never changes a seat id, an occupancy
  record or an owner, provided it goes through `identityFrom`.
- Layout files are small (about 27 bytes per seat at 11.5k seats) and decode in a few milliseconds.
- Determinism relies on `Math.sin/cos/pow` agreeing across the platforms that generate layouts (true
  for V8 on Linux and macOS). The file, not the generator, is the interchange format, and the lock
  detects any divergence.
- Replacing geometry may be refused when seats would no longer fit. That is intended: it forces a
  conscious decision to add rows, widen the model or retire seats.
- Other venues need only configuration (a venue package), not engine changes.

## Related

ADR 0002, ADR 0006 (sponsor seats are structurally separate), docs/venue-data-model.md,
docs/seat-layout-format.md.
