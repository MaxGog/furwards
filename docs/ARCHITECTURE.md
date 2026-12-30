# Furwards — Architecture

> Current architecture of the React frontend and Supabase backend. The code is authoritative.

## 1. Product overview

**Furwards** (public brand: **CLAY AWARDS**) is an annual community awards platform. It supports seasons, categories, fursona profiles, nominations, immutable voting, administrative moderation, and publication of aggregated results.

The repository is a static-hosted React application backed by Supabase. It does not require a custom application server.

## 2. Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 19, TypeScript | UI and client-side application logic |
| Build | Vite | Development server and production bundle |
| Routing | React Router `HashRouter` | Public pages and admin routes on static hosting |
| Backend SDK | `@supabase/supabase-js` v2 | Auth, PostgREST, RPC |
| Icons | Lucide React | Interface icons |
| Backend | Supabase / PostgreSQL | Persistent data, auth, RLS, RPC, views |
| Hosting | GitHub Pages / Nginx | Static production assets |
| CI | GitHub Actions | Database tests and Pages deployment |

## 3. Repository layout

```text
furwards/
├── frontend/
│   ├── public/
│   │   ├── assets/images/       # Brand, nominee and sponsor images
│   │   └── data/                # JSON fallback content
│   ├── src/
│   │   ├── app/                 # Application composition (future shared providers)
│   │   ├── components/          # Shared layout and UI components
│   │   ├── features/            # Auth, nominees, voting
│   │   ├── pages/               # Route-level pages
│   │   │   ├── AdminPage.tsx    # Admin route entry: auth gate, meta robots
│   │   │   ├── AdminPage.css    # Admin styles (shared by all sections)
│   │   │   └── admin/           # Admin workspace modules
│   │   │       ├── AdminWorkspace.tsx    # Section router + topbar + notices
│   │   │       ├── useAdminData.ts       # Loading & mutation hook
│   │   │       ├── utils.ts              # statusLabels, toLocal
│   │   │       └── sections/
│   │   │           ├── SeasonsSection.tsx
│   │   │           ├── SeasonDetailSection.tsx
│   │   │           ├── NominationsSection.tsx
│   │   │           ├── FursonasSection.tsx
│   │   │           └── PublishSection.tsx
│   │   ├── services/            # Supabase and domain data access
│   │   ├── styles/              # Global design system and responsive styles
│   │   ├── types/               # Shared domain types
│   │   ├── App.tsx              # Router and application composition
│   │   └── main.tsx             # React root
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── supabase/
│   ├── migrations/
│   ├── seed/
│   ├── snippets/
│   ├── tests/
│   └── config.toml
├── docs/
├── docker/
│   └── nginx.conf
├── .github/workflows/
├── Dockerfile
├── compose.yaml
└── Makefile
```

## 4. Frontend architecture

### Application composition

- `src/main.tsx` mounts React in `StrictMode`.
- `src/App.tsx` composes `HashRouter`, `AuthProvider`, scroll handling, and routes.
- `SiteLayout` owns the public header, navigation, footer, and sign-in dialog.
- The admin workspace has a separate layout and authorization gate.

### Routes

| Route | Page |
|---|---|
| `/#/` | Public landing page and nominations |
| `/#/results` | Published public results |
| `/#/admin` | Admin season overview |
| `/#/admin/seasons/:seasonId` | Season management |
| `/#/admin/seasons/:seasonId/publish` | Results preview and publication |
| `/#/admin/fursonas` | Fursona directory |

`HashRouter` is intentional: it supports client-side navigation on GitHub Pages without server rewrite configuration. The URL fragment is also used for in-page navigation.

### Feature boundaries

- `features/auth/` — Supabase session provider and sign-in dialog.
- `features/nominees/` — nominee presentation.
- `features/voting/` — voting UI and interaction logic.
- `pages/AdminPage.tsx` — admin **route entry**: Supabase auth check, `is_admin()` capability check, auth gate UI, and the `noindex, nofollow` meta tag for `/admin/*`.
- `pages/admin/` — admin **workspace modules** (section router, data hook, per-section editors). All admin UI lives under this tree.
- `pages/` — route-level public pages.
- `components/` — reusable layout components.
- `services/` — all Supabase access and domain queries/RPC calls.
- `types/` — domain contracts shared by features and services.

React components must not call Supabase directly. Add data access to a service and consume it from a page, feature, or hook. Keep components focused on rendering and user interaction; do not use direct DOM mutation or `innerHTML` rendering.

### Data flow

```text
React page / feature
        │
        ▼
Domain service (season, vote, results, admin)
        │
        ▼
Supabase client
        │ HTTPS + publishable key
        ▼
Supabase Auth / PostgREST / RPC
        │
        ▼
PostgreSQL + RLS + functions + views
```

### State management

- React state owns transient UI state (selected category, pending vote, form state, notices).
- `AuthProvider` owns the current Supabase session.
- `useAdminData` owns admin workspace state (loaded `seasons` / `season` / `fursonas` / `results`, plus `busy` / `error` / `notice`). Sections are stateless with respect to data fetching.
- Persistent domain data remains in PostgreSQL.
- The frontend does not store votes in `localStorage`.
- Avoid introducing a global state library unless cross-feature state becomes complex enough to justify it.

### Admin module structure

The admin workspace is intentionally split by concern so sections can be edited without touching each other:

| File | Responsibility |
|---|---|
| `pages/AdminPage.tsx` | Route entry. Runs the auth/authorization checks and renders either the gate UI or `<AdminWorkspace />`. |
| `pages/admin/AdminWorkspace.tsx` | Detects the active section from `useLocation` (`/admin/fursonas`, `/admin/nominations`, `/admin/seasons/:id[/publish]`), pulls data via `useAdminData`, renders the topbar + notices, and dispatches to a section component. |
| `pages/admin/useAdminData.ts` | Loads `seasons`, `season`, `fursonas`, `results` in one `refresh()` call and exposes a `run(action, success)` wrapper that handles `busy` / `error` / `notice` and re-fetches after mutations. |
| `pages/admin/utils.ts` | Shared constants and helpers (`statusLabels`, `toLocal`). |
| `pages/admin/sections/*.tsx` | Presentational + form logic per section. Each receives `run` and the data it needs as props; **no section owns its own fetching**. |

Conventions enforced by this split:

- **Mutations go through `run`.** A section never calls `setBusy` or `setError` itself; it just calls `run(() => api.adminXxx(...), 'Готово')`.
- **Data shape lives in the hook.** `season`, `fursonas`, `results`, and `seasons` are the single source for every section.
- **Section entry is stateless.** If a section needs new data, add it to `useAdminData.refresh()` — do not fetch inside the section.
- **CSS is shared.** One `AdminPage.css` covers all sections; do not fork per-section styles until a real need appears.

## 5. Backend contract

The frontend preserves the existing database contract:

- `cast_vote` — immutable user vote.
- `is_admin` — admin capability check for navigation and UI access.
- `admin_*` RPC functions — privileged season, category, nominee, fursona, and voting operations.
- `public_vote_results` — published aggregate results.
- `admin_vote_results` — administrative result preview.

The UI authorization check is not a security boundary. RLS and RPC permission checks in PostgreSQL remain authoritative. Never expose a Supabase secret/service-role key to the browser.

## 6. Supabase configuration

The Vite app reads build-time variables:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
```

For local development, copy `frontend/.env.example` to `frontend/.env.local` and fill in the local Supabase URL and publishable key. `VITE_` variables are embedded in the browser bundle; only public publishable/anon keys are permitted. Secret keys and database credentials must remain server-side.

If Supabase variables are absent, the public landing page loads fallback content from `frontend/public/data/`. Voting and admin features require Supabase.

## 7. Build and deployment

- Vite outputs the static app to `frontend/dist/`.
- GitHub Pages deployment is defined in `.github/workflows/pages.yml`.
- Configure repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for production builds.
- Configure GitHub Pages to use **GitHub Actions** as the deployment source.
- Keep `CNAME` in the Pages artifact when using the custom domain; add it to `frontend/public/CNAME`.
- Docker uses a Node build stage and serves `dist/` through Nginx.

## 8. Development commands

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
npm run lint
npm run build
npm run preview
```

From the repository root:

```bash
make dev       # Vite dev server
make build     # TypeScript check + production build
make up        # Docker build and start
make down      # Stop Docker Compose
make test      # Supabase database tests
```

## 9. Engineering principles

1. **React declarative UI.** Render from props and state; do not manipulate the DOM manually.
2. **Feature-oriented modules.** Keep domain flows in `features/`, reusable UI in `components/`, route composition in `pages/` and `App.tsx`.
3. **Service boundary.** Supabase calls belong in `services/` only.
4. **Server-side authority.** Votes, permissions, publication and integrity are enforced by PostgreSQL, RLS and RPC.
5. **Single source of truth.** Votes and published results are never authoritative in browser storage.
6. **Accessible interactions.** Use semantic elements, labels, keyboard-operable controls, and live status messages.
7. **Static-host compatible routing.** Keep `HashRouter` unless deployment gains rewrite support.
8. **No secrets in client builds.** Only publishable/anon credentials may use `VITE_` variables.
9. **Database reproducibility.** Migrations and pgTAP tests remain independent of the frontend build.
