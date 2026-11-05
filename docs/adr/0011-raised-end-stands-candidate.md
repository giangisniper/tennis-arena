# ADR 0011: Raised end stands (candidate)

Status: Proposed. Awaiting founder approval; the approved layout and the court-surround candidate are
unchanged.

## Context

The tall baseline backdrop is the intended look, but a 3.55 m wall in front of the current stands blocks
the court for 1,072 seats (3,748 under the stricter 16-target test). Lowering the wall was rejected:
professional venues raise the stands behind the backdrop.

## Decision

Add three opt-in designs (`?stands=A|B|C`): the M1 generator lifts seats vertically along one shared
smoothstep ramp (zero before |x| = 10 m, full at the flat ends), per tier, re-anchored on the approved
layout with `identityFrom` so every seat code, UUID, section, tier and inventory is identical and the
identity hash is unchanged; the geometry hash changes and has its own lock. The renderer builds terraces,
risers, tier walls, decks, aisles, rails, box fronts, pilasters and (in C) a stepped plinth from the same
lift function. Handrails are 0.85 m. The upper bowl, shell and roof are untouched.

## Consequences

- B and C leave no seat without a view of any of 16 targets (analytic and ray cast against the built
  mesh); A leaves 13.7%.
- The raised suites reduce the upper bowl's view over the suite boxes; the boxes' height is adjusted
  locally, and the remainder is documented (B 1,948, C 846 upper seats, approved 393).
- Recommendation: C. On approval: make it the default, delete the others and the switch, re-lock.
