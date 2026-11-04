# Retention schedule (proposed defaults, for professional confirmation)

Not legal advice (question L8). These are starting defaults chosen for data minimization.

| Data                                                     | Where it lives                   | Retention default                                                                                  |
| -------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------- |
| Raw captured social data (handles, comment text)         | `data/private/` (local, ignored) | Reduce text to a hash 90 days after the campaign closes                                            |
| Evidence images/screens                                  | `data/private/` (local, ignored) | Delete 90 days after close plus the dispute window                                                 |
| Social accounts that never registered                    | `data/private/`                  | Anonymize 6 months after the campaign closes                                                       |
| Public snapshots (anonymous aggregates, opted-in fields) | `public/data/`                   | Regenerated; opted-in entries removed on withdrawal                                                |
| Profiles and consents (future)                           | Backend, if ever authorized      | Until deletion request or account closure                                                          |
| Score ledger and audit log (future)                      | Backend or local                 | Retained, pseudonymized on deletion, to keep fairness evidence                                     |
| Commerce and accounting records (future)                 | Separate commerce schema         | Accounting retention period (commonly ten years in Italy, question T7), separate from profile data |

## Principles

- Collect the minimum. Prefer aggregates. Never publish anything that is not an explicit opt-in.
- Personal data never goes to the git repository, even a private one.
- Commenters who never register are still data subjects. A privacy notice is owed to them when
  their data is collected from a platform (question L8). Until that exists, collect aggregates only.
- Deletion and objection requests must be actionable: every record can be located by platform id
  or handle and removed or anonymized.
