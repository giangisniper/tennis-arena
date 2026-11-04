# B2B licensing and tenancy (design only)

Future licensing of the stadium and community technology to tennis clubs, academies, tournament
organizers and events. Nothing is offered. Questions L7 and T3 apply.

## Why the architecture already supports it

A venue is data plus an asset pack, not code (ADR 0002). A client deployment is a new venue
definition, theme and asset set, not a fork.

## Design

- A `tenant` concept sits above venue definitions: each tenant owns its venues, branding, assets,
  fan data and (if any) commerce configuration. Tenants do not share fan data.
- Each tenant can run with its own brand mode (`licensed` or `neutral`) and commercial-use setting.
- Tenant data is isolated at the data layer (separate rows with a tenant key and policies, or
  separate deployments, to be decided with the first real client).

## Due-diligence readiness (why docs/licenses.md exists)

- Every dependency has an allowed licence, recorded and machine-checked.
- Every creative asset has recorded provenance and licence, and prefers CC0.
- Blender sources are kept outside git; only exported assets are committed.
- No code or asset of unclear origin enters the repository.

## Open points for counsel

Ownership of the stadium models and code, licence terms and warranties, trademark clearance for
each client venue, data-processing roles for client fan data, and open-source obligations.
