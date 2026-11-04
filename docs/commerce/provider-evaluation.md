# Payment provider evaluation criteria

**No provider has been chosen, contacted, or registered with, and none is recommended here.** This
list only records what to look for after the activation gate is satisfied.

## Decide first: processor or merchant of record

- A **payment processor** moves the money, and the project remains the seller (it carries VAT,
  invoicing and consumer-law obligations).
- A **merchant of record** is the seller of record and typically handles VAT collection and
  remittance, at a higher fee.

Which is appropriate is a tax question (T5).

## Criteria

| Area            | Question                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Eligibility     | Does it serve an Italian seller or entity? What identity or business verification is needed?    |
| Account opening | Is a payment card or bank detail required to open it? Is there any monthly fee?                 |
| Fees            | Percentage and fixed fee per transaction, refund fees, dispute fees, payout fees.               |
| Tax             | VAT handling, invoices, receipts, one-stop-shop support, reporting exports.                     |
| Consumer law    | Support for withdrawal, refunds, subscription cancellation, and recorded consents.              |
| Integration     | Hosted checkout, signed webhooks, idempotency, test mode. Fits the `PaymentProvider` interface. |
| Data            | Where data is stored, controller/processor roles, retention, deletion.                          |
| Risk            | Account freezes, reserves, supported product categories (digital goods, subscriptions).         |
| Exit            | Can data and subscriptions be exported if we leave?                                             |

## Rule

A provider is introduced as an adapter implementing `PaymentProvider`, behind the flags, in a
reviewed change that cites the founder authorization. Its SDK and hosts are added to the guard
allow-lists only in that change.
