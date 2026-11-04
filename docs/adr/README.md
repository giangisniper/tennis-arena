# Architecture decision records

Short records of decisions that are expensive to reverse. Each one states the context, the
decision, and what it costs us. A decision is only changed by a new ADR that supersedes it.

| ADR                                             | Title                                        | Status   |
| ----------------------------------------------- | -------------------------------------------- | -------- |
| [0001](0001-stack-and-static-first.md)          | Stack and static-first delivery              | Accepted |
| [0002](0002-seat-identity-and-layout.md)        | Seat identity, layout and state separation   | Accepted |
| [0003](0003-social-ingestion-identity.md)       | Social ingestion pipeline and identity       | Accepted |
| [0004](0004-scoring-model.md)                   | Participation-day scoring model              | Accepted |
| [0005](0005-zero-cost-policy.md)                | Zero-cost policy                             | Accepted |
| [0006](0006-commerce-integrity-wall.md)         | Commerce integrity wall                      | Accepted |
| [0007](0007-seat-layout-format-and-identity.md) | Seat layout format and identity re-anchoring | Accepted |
| [0008](0008-3d-stadium-rendering.md)            | 3D stadium rendering                         | Accepted |
| [0009](0009-octagon-bowl-candidate.md)          | Rounded-octagon bowl (candidate)             | Proposed |
| [0010](0010-court-surround-candidate.md)        | Court surround (candidate)                   | Proposed |

ADRs 0001 to 0006 were approved by the founders as part of the v3 consolidated development
specification (2026-11-04). ADR 0007 records the concrete formats chosen in M1 for the seat identity
and layout decisions of ADR 0002. ADRs 0003 and 0004 describe decisions whose implementation arrives
in later milestones. ADR 0008 records the M2 rendering decisions (accepted for M2, pending the
founders' review of its pull request).
