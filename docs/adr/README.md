# Architecture decision records

Short records of decisions that are expensive to reverse. Each one states the context, the
decision, and what it costs us. A decision is only changed by a new ADR that supersedes it.

| ADR                                       | Title                                      | Status   |
| ----------------------------------------- | ------------------------------------------ | -------- |
| [0001](0001-stack-and-static-first.md)    | Stack and static-first delivery            | Accepted |
| [0002](0002-seat-identity-and-layout.md)  | Seat identity, layout and state separation | Accepted |
| [0003](0003-social-ingestion-identity.md) | Social ingestion pipeline and identity     | Accepted |
| [0004](0004-scoring-model.md)             | Participation-day scoring model            | Accepted |
| [0005](0005-zero-cost-policy.md)          | Zero-cost policy                           | Accepted |
| [0006](0006-commerce-integrity-wall.md)   | Commerce integrity wall                    | Accepted |

All six were approved by the founders as part of the v3 consolidated development specification
(2026-11-04). ADRs 0002 to 0004 describe decisions whose implementation arrives in later
milestones; M0 only prepares their boundaries.
