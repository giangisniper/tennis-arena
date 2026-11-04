# Sponsorship: contract outline and inventory rules (design only)

Sponsorship is modelled but **not sold** (`sponsorSalesEnabled` is `false`). No sponsor has been
approached. This is not a contract template and not legal advice (questions L6, L7, T3, T8).

## Preconditions before any sponsor conversation

- A commercially usable venue: a licensed venue or a neutral generic stadium variant with
  `commercialUse: 'allowed'`. The unofficial recreation of a real venue can never carry sponsors
  (`src/domain/venue/commercial-use.ts`).
- A legal entity able to contract and invoice, and a hosting arrangement whose terms permit
  commercial use.
- Professional review of the contract and advertising-disclosure rules.

## Inventory rules

- Sponsor seats are a distinct inventory class (`sponsor_reserved`, `sponsor_prize_pool`) and are
  never claimable through the ordinary community path.
- Placements (LED boards, courtside boards, court surface, facade, box signage) are separate from
  seats and booked through `AdBooking` with an approval step.
- Sponsored content is always labelled ("Partner" or "Sponsored") and platform branded-content
  tools are used where required.
- No tracking pixels or third-party scripts in creatives.

## What a sponsor can never buy

Points, rankings, winners, seat eligibility or priority, or fan personal data. Sponsor-funded
challenges follow the same community rules as any other and the sponsor does not choose winners.
Personal data is only shared with explicit, specific consent.

## Outline of terms

Parties and entities; placement, period and creative approval; disclosure obligations;
exclusivity and conflicts (including with official tournament sponsors); brand safety and removal
rights; fees, VAT and invoicing; termination; liability; data protection; governing law.
