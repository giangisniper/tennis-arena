/**
 * Neutral identifier types shared across domains. This is the ONLY module that both the commerce
 * domain and the rest of the product may import (ADR 0006): commerce may reference a profile by
 * id and nothing else from the community.
 */
declare const brand: unique symbol

export type Brand<T, B extends string> = T & { readonly [brand]: B }

/** Opaque id of a fan profile. */
export type ProfileId = Brand<string, 'ProfileId'>
