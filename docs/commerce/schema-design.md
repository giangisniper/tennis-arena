# Future commerce schema (design only, no migrations exist)

Nothing here may be created in any database until the activation gate is satisfied. The design
keeps commerce in its own schema, with no foreign key or join to community tables (W2). The only
reference to the rest of the product is an opaque `profile_id`.

## Principles

- Money is stored as integer minor units plus an ISO currency, never as floating point.
- The ledger is append-only. Corrections are new rows.
- Provider webhooks are written to an idempotent inbox before processing.
- Personal data is minimal and pseudonymous. Accounting records have their own retention class
  (commonly ten years in Italy, question T7) and are separated from profile data so erasure
  requests on the profile do not conflict with the duty to keep accounting records.
- Tax facts (rate, country, location evidence) are recorded per transaction, not recomputed later.

## Tables

| Table                | Purpose and key fields                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `products`           | kind (`cosmetic` or `membership`), name, grants (cosmetic capabilities only), active, tax_code           |
| `product_prices`     | product, amount_minor, currency, tax_inclusive, valid_from, valid_to                                     |
| `orders`             | profile_id, status, currency, totals, idempotency_key, created_at                                        |
| `order_items`        | order, product, quantity, unit_amount_minor, tax_rate, tax_amount_minor                                  |
| `payments`           | order, provider, provider_ref, status, amount_minor, captured_at                                         |
| `refunds`            | payment, amount_minor, reason, status, provider_ref, requested_at                                        |
| `invoices`           | order, external_invoice_ref, issued_at (invoicing may be done by the provider or the accountant)         |
| `provider_events`    | provider, event_id (unique), type, payload_hash, received_at, processed_at (idempotent inbox)            |
| `entitlement_grants` | profile_id, capability (cosmetic allow-list), product, source, valid_from, valid_to, revoked_at, reason  |
| `subscriptions`      | profile_id, plan, status, current_period_start/end, cancel_at_period_end (see subscription-design.md)    |
| `commerce_consents`  | profile_id, kind (terms, withdrawal-waiver, auto-renewal, age), version, accepted_at, evidence           |
| `tax_records`        | order, vat_rate, country, location_evidence, scheme (domestic or one-stop-shop), reported_in             |
| `commerce_ledger`    | append-only financial entries: entry_type, amount_minor, currency, order/payment/refund refs, created_at |

## Deliberately absent

No table in this schema references seats, points, rankings, assignments, tenures, challenges or
campaigns, and no community table references this schema. The wall tests check the type-level
version of this today and will check the database version when it exists.
