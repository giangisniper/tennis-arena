# ADR 0009: Rounded-octagon bowl (candidate)

Status: Proposed. Awaiting founder approval; the approved layout (v1) is unchanged.

## Context

The founders' reference photograph shows a bowl with four straight main sides and 45 degree corner
transitions. The approved bowl (v1) places rows as parallel offsets of a rounded rectangle, so each
outward row has a larger corner radius and the outer tiers read as an oval. Adjusting only the
exterior shell (previous refinement) cannot change that.

## Decision

Add an additive curve kind, `chamfered_rect`, whose rows are mitered offsets of a chamfered
rectangle with fillets (see `docs/stadium-3d.md`), and generate layout v2 with the existing M1
generator using `identityFrom` the approved layout. Keep the flat sides' constant section lengths
and let the chamfers absorb the growth, so frozen seat counts fit without forcing geometry. Ship it
as a previewable candidate (`?layout=candidate`, `pnpm layout:candidate`) with its own lock file and
leave v1 as the default until approval.

## Consequences

- Seat identities, codes, UUIDs, counts, tiers and inventory are unchanged (identity hash equal);
  only plan positions change (at most about 2 m) and the geometry hash changes.
- The domain gains a second family of row curves; old curves behave bit for bit as before.
- The shape change is modest by construction. A bolder octagon would change section seat counts and
  needs a separate decision.
- On approval: switch the default, replace the approved lock, delete the preview switch.
