/**
 * The only commerce mode that exists today is 'off'. Widening this union (for example to
 * 'sandbox' or 'live') is a deliberate, reviewed change that requires the written founder
 * authorization and the activation gate described in docs/commerce/activation-checklist.md.
 */
export type CommerceMode = 'off'
