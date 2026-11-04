# Commerce activation gate (G-C)

Commerce is off. This checklist defines what must be true before any real payment code, account,
SDK, checkout interface or transaction exists. Founder decisions 5 and 6: no money is collected
until this gate is satisfied.

## Gate

All of the following, in writing:

1. Entity and tax registration set up as advised by a tax professional (T1, T9).
2. Fiscal treatment of each stream documented, including voluntary support (T2 to T8).
3. Terms of sale, privacy notice, refund and withdrawal flows reviewed by counsel (L2 to L4, L8).
4. Provider or merchant of record chosen, with fees understood (provider-evaluation.md).
5. A backend exists to verify payment webhooks (a static site cannot).
6. Purchase age policy confirmed (L4).
7. Accounting and invoicing process defined.
8. Wall tests W1 to W8 pass, and the guards are green.
9. If competitions with prizes will exist: the promotional-competition assessment is done (L1).
10. For any sponsor or affiliate surface: the venue is licensed or a neutral generic variant, and
    `commercialUse` is `allowed` for it (L6, L7).
11. A signed authorization from the founders exists at `docs/approvals/commerce-authorization.md`.

## Authorization file format

`docs/approvals/commerce-authorization.md` must contain non-empty values for each of these lines,
or `pnpm guard:flags` fails CI:

```
Authorized by: <name(s) of the founders>
Date: <YYYY-MM-DD>
Scope: <exactly which streams and flags are being enabled>
```

It should also link the written professional advice that satisfies items 1 to 3.

## What changes in the same reviewed change

- The specific flag(s) in `src/config/flags.ts` (and, if needed, the `CommerceMode` type).
- The provider adapter and its SDK, with its hosts and package added to the guard allow-lists.
- `docs/costs.md`, `docs/licenses.md` and the privacy documents.
- The deliberate removal of the M0 tripwire test that asserts no authorization file exists.

## What this gate does not allow

Even after activation: no paid points, ranks, eligibility, priority, extra chances, early access to
competitions, loot boxes or paid randomness. The integrity wall is permanent (ADR 0006).
