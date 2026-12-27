# Security Policy

## Supported versions

Project is in active development. No public production launch yet, so there are no LTS branches.

| Version | Supported |
| --- | --- |
| `main` | ✅ active |
| `v0.x` tags | ⚠️ critical fixes only |
| Forks and derivatives | ❌ not maintained by the owner |

If you use a fork — report vulnerabilities to its maintainer, not this repository.

---

## Reporting a vulnerability

**Do not open a public issue with exploit details.** Public issues are visible to attackers before a fix lands.

**Preferred:** [GitHub Security Advisories](https://github.com/maxgog/furawards/security) → **Report a vulnerability**. Only you and the maintainer see it.

**Alternative** (if Advisories unavailable):

- Telegram: [@maxupshurlive](https://t.me/maxupshurlive) — private message
- Direct contact via [GitHub profile](https://github.com/maxgog)

Do not post details in Discussions, public issues, PRs, or community chats.

---

## What to include

- **Summary** — vulnerability class (broken access control, SQL injection, privilege escalation, XSS, …)
- **Component** — table, RPC (`cast_vote`, `admin_*`, `publish_season_results`), RLS policy, frontend module (`auth-widget.js`, `vote-service.js`, `voting.js`, `supabase.js`), workflow
- **Reproduction** — minimal sequence of requests or actions. For SQL — concrete `select`/`insert`/RPC calls
- **Expected vs actual** — what should happen per the model, what happens instead. Include SQLSTATE and error text if available
- **Environment** — local stack (`supabase start`) or production project, Supabase CLI version, PostgreSQL version
- **Severity** — [CVSS 3.1](https://www.first.org/cvss/calculator/3.1) score or at least critical / high / medium / low
- **PoC** — optional. If it contains real data or secrets, describe in words instead
- **Suggested fix** — optional

**Do not include:** real secrets (`sb_secret_...`, database password, OAuth client secrets), Supabase Auth tokens (`access_token`, `refresh_token`), `localStorage` contents, other users' personal data, exploit details in public channels.

---

## Scope

The project is a Supabase backend with RLS, RPCs, and a static frontend.

### In scope

- **RLS bypass** — reading or modifying data the user should not access
- **Voting rule bypass** — duplicate vote, vote change, vote for unapproved nominee, vote in inactive category, vote outside voting window
- **`cast_vote` grant bypass** — anonymous caller able to invoke the RPC (e.g. after `grant execute ... to anon` in a new migration)
- **Privilege escalation** — `voter` calling `admin_*` RPCs, changing role, publishing results, seeing live counts
- **SQL injection** — RPC functions, dynamic SQL, triggers
- **Early result leak** — `public_vote_results` returning rows before `results_published_at`
- **Self-promotion** — bypassing `protect_profile_role` through `profiles`
- **Deletion guard bypass** — removing a season/category/nominee that still has votes
- **Secret leak** — `sb_secret_...` (formerly `service_role`), database password, OAuth secrets in Git, frontend, logs, workflow
- **Storage issues** — public access to private files, upload/update/delete without admin rights
- **XSS** — user data rendered without escaping
- **Dependency vulnerabilities** — `@supabase/supabase-js`, Supabase CLI, Docker images
- **CI issues** — workflow that runs arbitrary code from PRs with secret access

### Out of scope

- **Sybil attacks** — mass account registration. The voting model limits one vote per user, not one user per person. Known limitation, not a vulnerability. See [docs/BACKEND_IMPLEMENTATION.md → Voting model](docs/BACKEND_IMPLEMENTATION.md#1-модель-голосования).
- **Missing CAPTCHA / rate limiting** — planned, not a bug
- **DDoS on GitHub Pages / Supabase** — outside our control
- **OAuth provider compromise** — Discord / Telegram / GitHub, outside our control
- **Social engineering, physical access, compromised browser / extensions** — outside scope

In doubt? Report. Better to close as out-of-scope than miss a real issue.

---

## Response timeline

Community project, best-effort:

| Stage | Target |
| --- | --- |
| Acknowledge | 3 business days |
| Initial assessment | 7 business days |
| Fix plan | 14 business days (critical/high) |
| Fix in `main` | depends on complexity; critical prioritized |
| Public disclosure | coordinated with reporter |

No response within these windows — message again on Telegram or open a **private** draft advisory.

---

## Disclosure policy

**Coordinated disclosure** with a 90-day embargo from confirmation (shorter if exploited in the wild or urgent).

After fix and deploy — public GitHub Security Advisory with description and CVE (if applicable). Reporter is credited (opt-in).

We ask you not to publish details before the agreed date. If we cannot agree on a timeline, discuss directly before going public.

---

## Recognition

Bug bounty is not available — community project, no budget. We credit reporters:

- GitHub Security Advisory
- [CHANGELOG.md](CHANGELOG.md) → Security section
- This file (for regular contributors)

---

## Security expectations

These are requirements, not suggestions. Violation is a potential vulnerability.

### Secrets

- Browser may hold **only** the publishable key (`sb_publishable_...`)
- `sb_secret_...` (formerly `service_role`), database password, OAuth client secrets — **never** in Git, frontend, or public logs
- `VITE_SUPABASE_ANON_KEY` must contain only the publishable/anon key. Vite embeds it in the browser bundle; protection is RLS
- CI secrets — GitHub Actions Secrets only. Not inline `env:`, not `echo` in logs
- `.env`, `supabase/.env`, `supabase/.temp/`, `supabase/.branches/`, `supabase/snippets/` — in `.gitignore`. `snippets/` are Studio scratch files with local UUIDs — never commit

### Data access

- **All** tables with user data have RLS. A new table without RLS — merge blocker
- Policies check `auth.uid()` and role server-side, not client checks
- Vote writes go **only** through `cast_vote`. Direct `INSERT/UPDATE/DELETE` on `votes` from the browser is forbidden
- Anon cannot call `cast_vote`: `revoke all ... from anon` in the migration. PostgREST returns `permission denied for function cast_vote` (401). Do not `grant execute ... to anon` without reason — this would open unauthenticated voting
- `getMyVotes()` returns `{}` for anon via RLS (`voter_id = auth.uid()`). Expected behavior
- Admin operations — via `admin_*` RPCs with `is_admin()` check
- Admin roles assigned manually by trusted admin only. No public admin registration
- First admin promotion requires `session_replication_role = replica` (bypasses `protect_profile_role`). A direct `UPDATE` from SQL Editor fails — see [docs/DATABASE.md → Admin setup](docs/DATABASE.md#10-назначение-администратора)

### Server-side checks

- **Never trust client-only checks.** UI can be bypassed (DevTools, curl, script)
- Client checks in the React voting UI (logged in? already voted?) are UX only. Real protection — `cast_vote` (RPC) and RLS on `votes`
- Voting window enforced **server-side** via `now()`, not browser clock
- Category `is_active`, nominee `is_approved`, season `status` — all checked inside RPCs
- `results_published_at` not set automatically. Publishing is an explicit admin action

### Voting model

- **One immutable vote** per user per category. `UNIQUE (season_id, category_id, voter_id)`
- **Public results** visible only when `status in ('completed', 'archived')` and `results_published_at IS NOT NULL`
- **Live counts** — `admin_vote_results()`, admin only
- **Anon `cast_vote`** — PostgREST rejects (`permission denied`, 401) due to `revoke from anon`. Frontend maps to "Войдите, чтобы проголосовать." Part of the design
- **`admin_open_voting`** auto-closes any other season in `voting` status and writes `season.auto_closed` to `admin_audit_log` — expected, not a bug

### Frontend

- React renders user-provided text as text nodes by default. Do not use `dangerouslySetInnerHTML` for database content; validate external URLs and preserve safe link attributes.
- `frontend/.env.local` is ignored by Git and holds local Vite settings. Only the publishable/anon key may use a `VITE_` variable; no secrets
- Supabase Auth session in `localStorage` under `sb-<project-ref>-auth-token`. Normal for SPA. Do not log `access_token`, do not send to third-party services
- Local dev: `enable_confirmations = false` (`supabase/config.toml`). Before public launch — enable email confirmation or switch to Discord OAuth; verify redirect URLs
- The React `AuthProvider` listens to `onAuthStateChange` and updates the session context. Features that depend on session state must react to that context or explicitly refetch their data.
- OAuth redirect URLs restricted to the list in Supabase Auth

### CI

- Workflows must not run arbitrary PR code **with access to secrets**. `pull_request_target` with PR code checkout — forbidden
- `db-tests.yml` runs local Supabase (`supabase start`), no secrets access. If deploying — secrets via GitHub Secrets only
- Artifacts (logs, builds) must not contain secrets

---

## Pre-launch checklist

Before opening voting to real users:

- [ ] RLS on all tables, including new ones
- [ ] `cast_vote` and `admin_*` RPCs — `revoke ... from anon`, `grant ... to authenticated`
- [ ] `cast_vote` still revoked from anon — `03_cast_vote.test.sql` verifies
- [ ] `getMyVotes()` returns `{}` for anon (RLS on `votes`)
- [ ] Storage policies (`furwards-media`): public read, write admin-only
- [ ] OAuth redirect URLs in Supabase Auth — trusted origins only
- [ ] Auth: email confirmations enabled (`enable_confirmations = true`) or switched to Discord OAuth
- [ ] `frontend/.env.local` is ignored by Git; verify no `sb_secret_` or service-role key is present in source or built `frontend/dist/`.
- [ ] `myVotes` is not in `localStorage` (only the Supabase auth token there)
- [ ] CAPTCHA (Turnstile / hCaptcha) before `cast_vote`
- [ ] Rate limiting before `cast_vote` (Edge Function or Cloudflare Worker)
- [ ] Anomaly monitoring (vote spikes, mass registration)
- [ ] Incident response plan: who disables voting, how results are rolled back
- [ ] `supabase test db` — green (8 files / 78 tests)
- [ ] All migrations applied to production (`supabase db push`)
- [ ] No uncommitted secrets, none in git history (`.env`, old keys, `sb_secret_...`)
- [ ] `supabase/snippets/` in `.gitignore` and absent from repo

---

## Researcher responsibilities

- **Act in good faith** — do not modify others' data, delete content, or disrupt the service
- **Do not profit** from the vulnerability
- **Do not publish** details before the agreed date
- **Do not attack production** beyond what's needed to reproduce. Local stack (`supabase start`) is the ideal environment
- **Do not enumerate** other users' accounts or access their data beyond PoC
- **Do not attempt to extract `sb_secret_...` via frontend** — it is not there. If you find it in the repository — that's a leak, report privately

When unsure whether an action is allowed — ask first.

---

## Contact

- **GitHub Security Advisories:** [github.com/maxgog/furwards/security/advisories](https://github.com/maxgog/furwards/security/advisories)
- **GitHub Issues (non-security):** [github.com/maxgog/furwards/issues](https://github.com/maxgog/furwards/issues)
