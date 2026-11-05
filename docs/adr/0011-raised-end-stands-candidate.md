# ADR 0011: Refined raised end stands (candidate)

Status: Proposed. Awaiting founder approval; the approved layout, V2 and the court-surround candidate
are unchanged.

## Context

A 3.55 m backdrop in front of the current stands blocks the court for the seats behind it. Three raised
designs (A, B, C) were previewed; the founders chose A as the starting point and asked for a smaller
backdrop, less lift and regular seating rings.

## Decision

One candidate, `?stands=A`: a 2.35 m backdrop (lower LED band + one row of panels, ids `-R1-` kept);
vertical-only seat lift (uniform 0.9-1.0 m for courtside, lower, suite and middle, plus 1.1 / 1.0 / 0.1 m
ramping up behind the baselines for courtside, lower, suite) via the M1 generator and `identityFrom`, so
codes, UUIDs, sections, tiers, inventory and the identity hash are unchanged; handrails 0.85 m; green
run-off. The upper bowl, shell and roof are untouched. B and C are removed.

## Consequences

- 0 of 11,588 seats lose any of 16 court targets (analytic and ray cast), 0.191 m clearance.
- Rows never dip along the ring; suite and middle levels are a uniform translation.
- The upper bowl loses part of its view over the suite box roof lines (387 to 1,254 seats, counting the boxes).
- On approval: make it the default, remove the switch, re-lock.
