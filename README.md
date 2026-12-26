# 🦊 Furwards

[![Database tests](https://github.com/maxgog/furwards/actions/workflows/db-tests.yml/badge.svg)](https://github.com/maxgog/furwards/actions/workflows/db-tests.yml)
[![Supabase](https://img.shields.io/badge/backend-Supabase-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Vanilla JS](https://img.shields.io/badge/frontend-Vanilla%20JS-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/docs/Web/JavaScript)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Annual community awards platform — nominations, participants, immutable server-side voting, admin panel, public results.

**Furwards** (brand: **CLAY AWARDS**) — a static website backed by Supabase. Seasons, categories, fursonas, nominations, votes and results live in PostgreSQL; business logic sits in RPC functions and RLS policies. No backend server to deploy — the frontend is plain HTML/CSS/JS.

---

## ✨ Features

- **Voting** — one immutable vote per user per category. Window enforced server-side via `now()`; duplicate attempts rejected with `23505`. Anonymous callers cannot invoke the vote RPC (`revoke from anon`).
- **Admin panel** (`admin.html`) — CRUD for seasons, categories, fursonas, nominees; open/close voting (auto-closes any other voting season); archive; publish/unpublish results; live vote counts; fursona participation view (all nominations across seasons).
- **Public results** — aggregated counts visible via `public_vote_results` only after an admin publishes them (`status in ('completed','archived')` and `results_published_at is not null`).
- **Audit trail** — every admin action lands in `admin_audit_log` (who, what, when, payload).
- **Auth** — Supabase Auth, email + password. Discord OAuth is planned.
- **Media** — Supabase Storage bucket `furwards-media`; upload/update/delete limited to admins.
- **JSON fallback** — when `config.js` is empty, the public site reads `data/*.json` for layout work. **Votes don't work** in this mode.

> **Known limitations.** No CAPTCHA or rate limiting yet — a determined actor could register multiple accounts and vote multiple times. Add Turnstile + rate limiting before public launch. See [SECURITY.md](SECURITY.md).

---

## 🧱 Tech stack

| | |
|---|---|
| Frontend | HTML, CSS, Vanilla JS (ES Modules) |
| Backend | Supabase — PostgreSQL, Auth, Storage, RLS, RPC |
| Database | PostgreSQL 17 |
| Data access | `@supabase/supabase-js` v2 (ESM via jsDelivr) |
| Tests | pgTAP via Supabase CLI (`supabase test db`) |
| CI | GitHub Actions |
| Local | Docker Compose (Nginx) + Supabase CLI |

---

## 🚀 Quick start

### 1. Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) — `brew install supabase/tap/supabase` on macOS, or `npx supabase`
- `make` (optional)

On Windows, use WSL2.

### 2. Clone and start the stack

```bash
git clone https://github.com/maxgog/furawards.git
cd furawards
make up
```

First run downloads Supabase images (2–5 min).

| Service | URL |
| --- | --- |
| Site | <http://localhost:8080> |
| Admin | <http://localhost:8080/admin.html> |
| Studio | <http://127.0.0.1:54323> |
| Mailpit | <http://127.0.0.1:54324> |

### 3. Configure `config.js`

```bash
supabase status
```

Copy `Project URL` and `Publishable` key into `config.js`:

```js
window.FURWARDS_CONFIG = {
  supabaseUrl: "http://127.0.0.1:54321",
  supabaseAnonKey: "sb_publishable_...",
  authProvider: "email"
};
```

> **Publishable** key is safe to ship to the browser. **Secret** key (`sb_secret_...`, formerly `service_role`) is for server-side only — never put it in `config.js`.

### 4. Create the first admin

1. Open <http://localhost:8080> → **Войти** → create an account (email + password). The `handle_new_user` trigger creates a `profiles` row with `role = 'voter'`.
2. Open Studio → SQL Editor and promote yourself:

```sql
begin;
  set local session_replication_role = replica;
  update public.profiles
  set role = 'admin'
  where id = (select id from auth.users where email = 'your@email');
  set local session_replication_role = origin;
commit;
```

`session_replication_role = replica` bypasses the `protect_profile_role` trigger — a direct `UPDATE` from the SQL Editor fails because `auth.uid()` is `null` there.

1. Open <http://localhost:8080/admin.html> and sign in.

### Stop

```bash
make down
```

### Other commands

```bash
make frontend    # Nginx only
make backend     # Supabase only
make db-reset    # rebuild local DB from migrations (drops data)
```

> Always open the site over HTTP, not `file://` — browsers block `fetch` and ES modules from file URLs. The Nginx container serves `.js/.css/.html` with `Cache-Control: no-store`; if you serve the site another way and changes don't appear, hard-reload (Cmd+Shift+R).

---

## 🧪 Tests

```bash
supabase start
supabase db reset --no-seed    # apply all migrations from scratch
supabase test db               # run pgTAP
```

Expected: `Files=8, Tests=78, Result: PASS`.

CI runs the same on every push and PR touching `supabase/**`. See [CONTRIBUTING.md](CONTRIBUTING.md) for writing new tests.

---

## 🌐 Deploy

The frontend is fully static — GitHub Pages or Cloudflare Pages works out of the box. The admin panel is served from the same origin at `/admin.html` (`<meta name="robots" content="noindex">`).

The backend is a managed Supabase project. **Use two projects** — staging and production. Push migrations to staging, verify, then push to production.

```bash
supabase link --project-ref <staging-ref>
supabase db push
```

Add your site origin to **Authentication → URL Configuration** in each project. Then set `config.js` with that project's URL and publishable key.

> Never commit `sb_secret_...`, database passwords, or OAuth client secrets. The only key in `config.js` should be the publishable one — it ends up in the browser anyway, protection comes from RLS.

Detailed steps — [docs/DATABASE.md](docs/DATABASE.md).

---

## 🗂 Project structure

```
furwards/
├── admin.html                # admin panel — separate entry point, noindex
├── index.html                # public site
├── config.js                 # public frontend config
├── assets/
│   ├── css/                  # main.css, awards.css, admin.css
│   └── js/
│       ├── app.js            # public composition root
│       ├── core/             # data loading, navigation
│       ├── pages/            # page renderers
│       ├── features/         # auth, voting, admin/*
│       └── services/         # supabase client + repositories
├── data/                     # JSON fallback when config.js is empty
├── docs/                     # detailed documentation
└── supabase/
    ├── migrations/           # 12 migrations — schema, RLS, RPCs, views
    ├── seed/                 # optional demo data
    └── tests/database/       # 8 pgTAP test files
```

---

## 📚 Documentation

- [Architecture](docs/ARCHITECTURE.md) — layers, import rules, data flow
- [Database](docs/DATABASE.md) — schema, RPCs, RLS, migrations, admin setup
- [Backend decisions](docs/BACKEND_IMPLEMENTATION.md) — voting model, visibility, audit trail, venue fields
- [Content guide](docs/CONTENT_GUIDE.md) — managing seasons, categories, fursonas, nominees
- [Changelog](CHANGELOG.md)
- [Security policy](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for workflow, conventions, and PR checklist.

---

## 📄 License

MIT — see [LICENSE](LICENSE).

---

## 💬 Contacts

- **Organizer:** Hoshi_TC — [Telegram](https://t.me/hoshitc)
- **Developer:** Max Upshur — [Telegram](https://t.me/maxupshurlive)
- **Issues:** [github.com/maxgog/furwards/issues](https://github.com/maxgog/furwards/issues)
- **Discussions:** [github.com/maxgog/furwards/discussions](https://github.com/maxgog/furwards/discussions)

Security reports — private, via GitHub Security Advisories or Telegram.
