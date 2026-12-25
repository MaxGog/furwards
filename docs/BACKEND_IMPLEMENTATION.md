# Furwards backend: implementation decisions

This document records the first backend hardening step. It complements `DATABASE.md` and `ARCHITECTURE.md`.

## Voting rules

- A signed-in user may cast one vote per season/category.
- A successfully stored vote is immutable. The client cannot update or delete it.
- PostgreSQL enforces uniqueness with `votes(season_id, category_id, voter_id)`.
- `cast_vote()` is the only supported write path. It checks authentication, season status and server time, active category, and approved nominee.
- A duplicate submission returns a conflict; it never replaces the original nominee.
- The season row is locked for the duration of validation and insertion to avoid accepting a vote concurrently with a season status change.

## Results visibility

- While a season is in `voting`, live aggregates are available only through `admin_vote_results()` to an authenticated admin.
- Public aggregates are exposed by `public_vote_results` only when the season is `completed` or `archived` and `results_published_at` is set.
- `results_published_at` must be set by an administrator as part of the completion/publication workflow. Do not set it when voting starts.
- Raw vote rows are not exposed to anonymous users. Users may read their own vote; admins can inspect votes under RLS.

## Roles

The original enum contains `voter`, `moderator`, and `admin`. For compatibility, this migration does not destructively rebuild the enum. The application model is two-role: `voter` and `admin`. `is_staff()` now grants staff privileges only to `admin`; the legacy `moderator` enum value has no elevated permissions and should not be offered in the UI or assigned to users.

## Apply

Apply migrations in order:

1. `202611250001_initial_schema.sql`
2. `202612250001_lock_votes_and_results.sql`

For an existing Supabase project, apply only the second migration after confirming the first is already installed. Prefer Supabase CLI migration workflows for repeatable environments; SQL Editor is suitable for a one-off development project.

## Manual verification checklist

Use two test accounts: one admin and one voter.

1. As voter, cast a vote in an active category: it succeeds.
2. Submit the same vote again: it fails with a duplicate-vote conflict.
3. Try another nominee in the same category: it also fails; the original vote remains unchanged.
4. Try to vote in a different active category: it succeeds once.
5. Try before `voting_starts_at`, after `voting_ends_at`, or when status is not `voting`: it fails.
6. Try an inactive category or unapproved nominee: it fails.
7. As voter, call `admin_vote_results`: it fails with permission denied.
8. As admin, call `admin_vote_results`: it returns live aggregate counts.
9. Before completion, query `public_vote_results`: no rows for the active season.
10. After an admin sets status to `completed` and `results_published_at`, public aggregate results become visible.

This is a database hardening migration, not yet the complete frontend integration. The current `features/voting.js` still writes to `localStorage`; it must be switched to a repository calling `supabase.rpc('cast_vote', ...)` before the production site is a real voting system.
