# Furwards

[![Database tests](https://github.com/maxgog/furwards/actions/workflows/db-tests.yml/badge.svg)](https://github.com/maxgog/furwards/actions/workflows/db-tests.yml)
[![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Backend](https://img.shields.io/badge/backend-Supabase-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Annual community awards platform — seasons, nominations, immutable voting, administration, and published results.

**Furwards** (public brand: **CLAY AWARDS**) is a React + TypeScript static web application backed by Supabase. PostgreSQL is the source of truth for seasons, participants, nominations, votes, permissions, and results. The frontend is deployed as static assets; no custom application server is required.

## Features

- Public awards landing page and category browsing.
- Supabase email/password authentication.
- One immutable vote per authenticated user per category, enforced by the `cast_vote` RPC and database constraints.
- Admin workspace for season and category management, nominee approval, voting controls, fursona directory, and result publication.
- Public result display only after publication.
- Administrative audit trail in `admin_audit_log`.
- JSON fallback content for frontend development without a configured Supabase project. Voting and administration are unavailable in fallback mode.

> **Security note:** the client-side admin check is only a UI gate. RLS and database RPC permissions are the security boundary. Never put a Supabase secret/service-role key in the frontend. CAPTCHA and rate limiting should be evaluated before a broad public launch; see [SECURITY.md](SECURITY.md).

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, React Router |
| Tooling | Vite, ESLint |
| Backend SDK | `@supabase/supabase-js` v2 |
| Backend | Supabase, PostgreSQL, Auth, RLS, RPC, views |
| Hosting | GitHub Pages or Docker + Nginx |
| Database tests | pgTAP via Supabase CLI |
| CI | GitHub Actions |

## Repository layout

```text
frontend/              React application and static public assets
supabase/              SQL migrations, seed data, database tests
backend/                Reserved for future server-side services
Dockerfile              Multi-stage frontend build and Nginx runtime
compose.yaml             Local frontend container
.github/workflows/       Database tests and GitHub Pages deployment
docs/                    Architecture and implementation guides
```

## Quick start

### Requirements

- Node.js 22 or newer
- npm
- Docker Desktop and Supabase CLI for local backend development

### Frontend

```bash
git clone https://github.com/MaxGog/furwards.git
cd furwards
cd frontend
cp .env.example .env.local
```

Set the local Supabase URL and public publishable/anon key in `frontend/.env.local`:

```dotenv
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

Install and run:

```bash
npm install
npm run dev
```

Vite prints the local development URL. Production validation:

```bash
npm run lint
npm run build
npm run preview
```

### Backend

From the repository root:

```bash
supabase start
supabase status
supabase db reset
supabase test db
```

See [DATABASE.md](docs/DATABASE.md) and [BACKEND_IMPLEMENTATION.md](docs/BACKEND_IMPLEMENTATION.md) for schema, RPC, RLS, and local backend details.

### Docker

Provide the public Supabase variables to the Docker build, then run:

```bash
export VITE_SUPABASE_URL=http://127.0.0.1:54321
export VITE_SUPABASE_ANON_KEY=sb_publishable_...
docker compose up --build -d
```

The site is available at <http://localhost:8080>.

## GitHub Pages deployment

1. In repository **Settings → Pages**, select **GitHub Actions** as the build and deployment source.
2. Add repository Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Add the custom domain file at `frontend/public/CNAME` if the project uses one.
4. Push to `main`; `.github/workflows/pages.yml` builds `frontend/` and deploys `frontend/dist/`.

The app uses `HashRouter`, so public and admin navigation works on static hosting without server-side route rewrites. Admin routes are under `/#/admin`.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Backend implementation](docs/BACKEND_IMPLEMENTATION.md)
- [Database](docs/DATABASE.md)
- [Content guide](docs/CONTENT_GUIDE.md)
- [Security policy](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

## License

MIT. See [LICENSE](LICENSE).

## 💬 Contacts

- **Organizer:** Hoshi_TC — [Telegram](https://t.me/hoshitc)
- **Developer:** Max Upshur — [Telegram](https://t.me/maxupshurlive)
- **Issues:** [github.com/maxgog/furwards/issues](https://github.com/maxgog/furwards/issues)
- **Discussions:** [github.com/maxgog/furwards/discussions](https://github.com/maxgog/furwards/discussions)
