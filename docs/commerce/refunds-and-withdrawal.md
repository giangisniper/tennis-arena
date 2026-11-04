# Refund and withdrawal flow (design only)

Not legal advice. Confirm every point with counsel (question L2) before implementation.

## Records to keep for every sale

- The terms version accepted, with timestamp.
- For digital content: the buyer's express request for immediate supply and acknowledgement that
  the withdrawal right may be lost once supply begins, where that mechanism applies.
- Auto-renewal consent for subscriptions.
- The age confirmation used.
- Price, tax rate, country and the evidence used to determine location.

## Flow

1. The buyer asks for a refund, or uses the withdrawal function (the EU online withdrawal button is
   reported to apply from 19 June 2026, secondary sources, confirm).
2. A refund record is created (`customer_request`, `withdrawal_right`, `duplicate`, `fraud` or
   `service_issue`) and sent to the provider through the `PaymentProvider.refund` boundary.
3. On the provider's confirmation (idempotent webhook), the matching cosmetic entitlements are
   revoked (`revoked_at`, `revoke_reason`).
4. The ledger receives compensating entries. Nothing is edited or deleted.
5. Community state (points, seat, tenure, rank) is not touched at any step (W8).

## Retention

Refund and invoice records follow the accounting retention class (question T7), separate from
profile data. Deleting a profile pseudonymizes it in these records but does not remove the
accounting evidence.

## Edge cases to decide with counsel

Partial refunds, chargebacks and disputes, refunds after the subscription period has been used,
and the handling of minors' purchases.
