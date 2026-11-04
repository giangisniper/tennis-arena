# Data protection impact assessment: outline

A skeleton for the assessment to be completed with a professional before real personal data is
processed at scale (question L8). Not a completed DPIA.

1. **Processing description:** social comments and handles (manual import), fan profiles, public
   display of opted-in nicknames and avatars, score ledger, seat assignments, and (future) payment
   records.
2. **Purposes and lawful bases:** per purpose, with the balancing test where legitimate interest is
   relied on. Public display is opt-in and consent-based.
3. **Necessity and proportionality:** data minimization measures (pseudonymous keys, hashes instead
   of text, aggregates, short retention).
4. **Data subjects:** fans (age 16 or over by our rule), commenters who never register.
5. **Risks:** public exposure of handles, impersonation, minors, re-identification from published
   snapshots, misuse by sponsors, breach of local data files, retention conflicts with accounting
   duties.
6. **Mitigations:** privacy-snapshot guard, local-only personal data, no third-party scripts, opt-in
   defaults, separate commerce schema, retention schedule, deletion workflow.
7. **Processors and transfers:** hosting, backend, payment provider (future), none introduced yet.
8. **Rights handling:** access, rectification, erasure, objection, portability, and the Article 14
   notice to people whose data is collected indirectly.
9. **Review cadence and sign-off.**
