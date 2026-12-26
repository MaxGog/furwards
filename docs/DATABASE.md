# Furwards Database

Furwards uses **PostgreSQL with Supabase**.

The database schema is managed through migrations in `supabase/migrations/`. Migrations are the single source of truth. Do not modify the production schema manually through the SQL Editor.

Related documentation:

- [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [CONTENT_GUIDE.md](./CONTENT_GUIDE.md)

---

## 1. Migrations

Migrations are applied in lexicographical order.

| Migration | Description |
| --- | --- |
| `20261124000000_bootstrap_extensions.sql` | Installs `pgcrypto` and `pgtap`. |
| `20261125000000_initial_schema.sql` | Initial tables, enums, indexes, RLS, `cast_vote`, Storage bucket and profile role protection. |
| `20261125000001_votes_immutable_and_results.sql` | Immutable voting, `admin_vote_results` and `public_vote_results`. |
| `20261125000002_staff_and_visibility.sql` | Admin role model, public visibility policies and voter index. |
| `20261125000003_delete_protection.sql` | Prevents deleting seasons, categories and nominees with votes. |
| `20261125000004_publication.sql` | Adds `publish_season_results`. |
| `20261125000005_updated_at_triggers.sql` | Automatic `updated_at` triggers. |
| `20261125000006_handle_new_user.sql` | Creates profiles after user registration. |
| `20261125000007_admin_audit_log.sql` | Adds the administrative audit log. |
| `20261226000000_venue_and_banner.sql` | Adds category banners, ceremony venue fields and `season_ceremony`. |
| `20261226000001_admin_rpc.sql` | Adds administrative CRUD RPCs and audit logging. |
| `20261226000002_admin_voting_control.sql` | Adds voting controls, season archiving and fursona participation lookup. |

### Migration rules

- Never rename or rewrite an applied migration.
- Add schema changes through new migrations.
- New tables with user data require RLS policies and tests.
- New RPCs must explicitly revoke access from `public` and `anon`, then grant it to `authenticated`.
- Run database tests after every migration:

```bash
supabase db reset --no-seed
supabase test db
```

---

## 2. Tables

| Table | Purpose |
| --- | --- |
| `profiles` | User accounts and roles. |
| `seasons` | Award seasons, voting periods and ceremony details. |
| `categories` | Award categories within a season. |
| `fursonas` | Reusable public fursona profiles. |
| `social_links` | Social links associated with a fursona. |
| `gallery_items` | Fursona portfolio items. |
| `nominees` | Fursona participation in a season category. |
| `votes` | Immutable user votes. |
| `admin_audit_log` | Administrative action history. |

### Important fields and constraints

**`profiles`**

- `id` references `auth.users.id`.
- `role` is `voter` by default or `admin`.
- `moderator` remains in the enum for compatibility but grants no privileges.
- `username` is unique and must match `^[a-zA-Z0-9_.-]{2,32}$`.

**`seasons`**

- `year` and `slug` are unique.
- `status`: `draft`, `nominations`, `voting`, `completed`, `archived`.
- `voting_starts_at` and `voting_ends_at` define the voting period.
- `results_published_at` is set explicitly when results are published.
- `venue_kind`: `online`, `offline` or `hybrid`.
- Venue fields: `venue_name`, `venue_address`, `venue_city`, `venue_country_code`, `venue_url`.
- Ceremony fields: `ceremony_starts_at`, `ceremony_ends_at`.
- The country code uses ISO 3166-1 alpha-2 format.

**`categories`**

- `UNIQUE (season_id, slug)`.
- `is_active` controls public visibility and voting availability.
- `banner_url` stores an optional category banner.

**`fursonas`**

- `slug` is globally unique.
- Fursona profiles can be reused across seasons and categories.

**`nominees`**

- `UNIQUE (season_id, category_id, fursona_id)`.
- `is_approved` must be explicitly enabled before a nominee becomes publicly visible.
- Composite foreign keys ensure that a nominee belongs to the specified season and category.

**`votes`**

- `UNIQUE (season_id, category_id, voter_id)`.
- Composite foreign keys prevent voting for a nominee from another category or season.
- Votes cannot be updated or deleted through the application.
- Votes can only be created through `cast_vote()`.

**`admin_audit_log`**

- Stores `actor_id`, `action`, `entity_type`, `entity_id`, `payload` and `created_at`.
- Only administrators can read the audit log.
- Administrative actions are logged through RPC functions.

---

## 3. Integrity Rules

- A season year must be unique.
- Category slugs must be unique within a season.
- Fursona slugs must be globally unique.
- A fursona can only appear once in a category within a season.
- Each authenticated user can cast **one immutable vote per category per season**.
- Votes cannot be changed or withdrawn.
- Seasons, categories and nominees with existing votes cannot be deleted.
- Seasons with votes should be archived instead of deleted.
- Users cannot change their own role.
- Voting and ceremony end times must be later than their respective start times.

---

## 4. RPC Functions

All administrative RPC functions require an authenticated administrator.

They use `SECURITY DEFINER`, validate administrator access with `auth.uid()` and `is_admin()`, and are executable by `authenticated` users only.

### Voting

| Function | Description |
| --- | --- |
| `cast_vote(uuid, uuid, uuid)` | Records an immutable vote. |
| `admin_vote_results(uuid)` | Returns live vote counts to administrators. |

`cast_vote()` validates:

- Authentication.
- Season existence and `voting` status.
- Voting start and end times.
- Category activity and season ownership.
- Nominee approval and category ownership.
- Duplicate votes.

Important SQLSTATE codes:

| SQLSTATE | Meaning |
| --- | --- |
| `28000` | Authentication required. |
| `42501` | Administrator access required. |
| `P0002` | Requested entity not found. |
| `22023` | Invalid input or business rule violation. |
| `55000` | Voting is not available. |
| `23505` | Duplicate vote. |

The season row is locked during vote validation and insertion to prevent race conditions when voting is closed.

### Season management

| Function | Description |
| --- | --- |
| `admin_list_seasons()` | Lists all seasons, including drafts and archived seasons. |
| `admin_get_season(uuid)` | Returns a season with nested categories, nominees and fursona data. |
| `admin_create_season(...)` | Creates a season. |
| `admin_update_season(...)` | Updates season details, status and ceremony information. |
| `admin_open_voting(uuid, integer)` | Opens voting for a specified number of days. |
| `admin_close_voting(uuid)` | Closes voting and changes the status to `completed`. |
| `admin_archive_season(uuid)` | Archives a completed or currently voting season. |
| `publish_season_results(uuid)` | Publishes results and completes the season. |
| `admin_unpublish_results(uuid)` | Hides previously published results. |

`admin_open_voting()`:

- Accepts a duration between 1 and 365 days.
- Sets `voting_starts_at` and `voting_ends_at`.
- Clears `results_published_at`.
- Automatically closes any other season currently in `voting` status.
- Logs all changes to `admin_audit_log`.

Closing voting does **not** publish results. Publication is a separate administrative action.

### Category management

| Function | Description |
| --- | --- |
| `admin_create_category(...)` | Creates a category. |
| `admin_update_category(...)` | Updates category details, banner, order and activity status. |

### Nominee management

| Function | Description |
| --- | --- |
| `admin_add_nominee(...)` | Adds a fursona to a category. |
| `admin_set_nominee_approved(uuid, boolean)` | Approves or unapproves a nominee. |
| `admin_delete_nominee(uuid)` | Deletes a nominee if it has no votes. |

New nominees are created with `is_approved = false`. Approval must be explicit.

### Fursona management

| Function | Description |
| --- | --- |
| `admin_list_fursonas(text)` | Searches fursona profiles for the nominee picker. |
| `admin_create_fursona(...)` | Creates a fursona profile. |
| `admin_update_fursona(...)` | Updates a fursona profile. |
| `admin_get_fursona_participation(uuid)` | Lists a fursona's nominations across seasons, including approval status and vote counts. |

### Administrative security

All administrative RPCs:

- Require a valid authenticated user.
- Check `is_admin()`.
- Reject anonymous and non-administrator calls.
- Use `SECURITY DEFINER` with `search_path = public`.
- Revoke execution from `public` and `anon`.
- Grant execution to `authenticated`.

Write operations are recorded in `admin_audit_log`.

---

## 5. Views

### `public_vote_results`

Returns aggregated results:

`(season_id, category_id, nominee_id, vote_count)`

Results are visible only when:

- Season status is `completed` or `archived`.
- `results_published_at IS NOT NULL`.

The view uses `security_barrier = true` and grants `SELECT` to `anon` and `authenticated`.

Before publication, the view returns no rows for the season.

### `season_ceremony`

Returns:

- `season_id`
- `year`
- `title`
- `status`
- `ceremony_starts_at`
- `ceremony_ends_at`
- `venue` (`jsonb`)

The `venue` object contains available venue fields without null values.

---

## 6. Triggers

| Trigger | Table | Purpose |
| --- | --- | --- |
| `protect_profile_role_before_update` | `profiles` | Prevents unauthorized role changes. |
| `prevent_delete_season_with_votes` | `seasons` | Protects seasons with votes. |
| `prevent_delete_category_with_votes` | `categories` | Protects categories with votes. |
| `prevent_delete_nominee_with_votes` | `nominees` | Protects nominees with votes. |
| `set_updated_at_seasons` | `seasons` | Updates `updated_at`. |
| `set_updated_at_categories` | `categories` | Updates `updated_at`. |
| `set_updated_at_fursonas` | `fursonas` | Updates `updated_at`. |
| `on_auth_user_created` | `auth.users` | Creates a profile after registration. |

---

## 7. Row Level Security

RLS is enabled for application tables.

| Table | Access rules |
| --- | --- |
| `profiles` | Users can read and update their own profiles. Administrators can manage profiles. |
| `seasons` | Staff can manage seasons. Public users can read non-draft seasons. |
| `categories` | Staff can manage categories. Public users can read active categories from visible seasons. |
| `nominees` | Staff can manage nominees. Public users can read approved nominees in active categories. |
| `fursonas` | Public read access; staff management. |
| `social_links` | Public read access; staff management. |
| `gallery_items` | Public read access; staff management. |
| `votes` | Users can read their own votes. Staff can read all votes. No direct write policies. |
| `admin_audit_log` | Administrators can read entries. Inserts are performed through RPC functions. |

### Storage

Bucket: `furwards-media`

- Public read access.
- Upload, update and delete restricted to staff.
- Maximum file size: `10 MiB`.
- Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`, `image/gif`.

Store public object URLs in database records.

Private file storage and signed URLs are not currently configured.

---

## 8. Setup

### Local database

Requirements:

- Docker Desktop.
- Supabase CLI.

Start the local environment:

```bash
supabase start
```

Reset the database and apply all migrations:

```bash
supabase db reset --no-seed
```

Run database tests:

```bash
supabase test db
```

### Existing Supabase project

1. Create a project in the Supabase Dashboard.
2. Link the repository:

```bash
supabase link --project-ref <project-ref>
```

1. Apply migrations:

```bash
supabase db push
```

1. Configure authentication providers and redirect URLs.
2. Assign the first administrator manually.

Do not apply migrations manually through the SQL Editor.

**Note:** `pgtap` is installed by the bootstrap migration. If it is unavailable in a managed production environment, configure the production migration process separately from the local and CI test setup.

### Seed data

`supabase/seed/seed.sql` contains optional demo data, including a 2026 season in `nominations` status.

It does not contain real nominees.

---

## 9. Local Development

Useful Make commands:

| Command | Description |
| --- | --- |
| `make backend` | Starts Supabase services. |
| `make db-reset` | Resets the local database. |
| `make up` | Starts Supabase and Nginx. |
| `make down` | Stops all services. |

Local service URLs:

| Service | URL |
| --- | --- |
| API (Kong) | `http://127.0.0.1:54321` |
| PostgreSQL | `127.0.0.1:54322` |
| Studio | `http://127.0.0.1:54323` |
| Mailpit | `http://127.0.0.1:54324` |

Configuration: `supabase/config.toml`.

The frontend currently runs in demo mode:

- Reads data from JSON files.
- Stores selections in `localStorage`.
- Does not automatically connect to Supabase.

Starting the Supabase backend does not enable frontend authentication or API integration. These must be implemented separately.

---

## 10. Administrator Setup

The first administrator must be assigned manually.

1. Register the user.
2. Open **Authentication → Users** in Supabase.
3. Copy the user's UUID.
4. Execute:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = '<USER_UUID>';
```

Use only a verified UUID.

Public administrator registration is not available. Users cannot promote themselves because the `protect_profile_role` trigger prevents unauthorized role changes.

---

## 11. Useful SQL Queries

### Create a season

```sql
INSERT INTO public.seasons (year, title, slug, description, status)
VALUES (
  2027,
  'CLAY AWARDS 2027',
  '2027',
  '2027 Awards',
  'draft'
)
RETURNING id;
```

### Configure ceremony details

```sql
UPDATE public.seasons
SET venue_kind = 'offline',
    venue_name = 'ConFuzzled',
    venue_address = '123 Example St',
    venue_city = 'London',
    venue_country_code = 'GB',
    venue_url = 'https://confuzzled.org.uk',
    ceremony_starts_at = '2026-05-23 18:00:00+00',
    ceremony_ends_at = '2026-05-23 21:00:00+00'
WHERE id = '<SEASON_UUID>';
```

For an online ceremony, use `venue_kind = 'online'` and provide the relevant name, URL and time. Physical address fields can remain empty.

### Create a category

```sql
INSERT INTO public.categories (
  season_id,
  title,
  slug,
  description,
  icon,
  banner_url,
  sort_order,
  is_active
)
VALUES (
  '<SEASON_UUID>',
  'Furry Streamer of the Year',
  'furry-streamer',
  'The most outstanding streamer of the season',
  '🎥',
  NULL,
  40,
  true
)
RETURNING id;
```

### Create a fursona

```sql
INSERT INTO public.fursonas (
  slug,
  display_name,
  short_bio,
  avatar_url
)
VALUES (
  'fursona-slug',
  'Fursona Name',
  'Short description',
  'https://<project>.supabase.co/storage/v1/object/public/furwards-media/avatars/fursona-slug.webp'
)
RETURNING id;
```

### Add a nominee

```sql
INSERT INTO public.nominees (
  season_id,
  category_id,
  fursona_id,
  sort_order,
  is_approved
)
VALUES (
  '<SEASON_UUID>',
  '<CATEGORY_UUID>',
  '<FURSONA_UUID>',
  10,
  false
)
RETURNING id;
```

Approve the nominee only after reviewing the submitted information.

### Open voting

Preferred method — administrative RPC:

```sql
SELECT public.admin_open_voting('<SEASON_UUID>', 7);
```

This opens voting for seven days and automatically closes any other active voting season.

### Close voting

```sql
SELECT public.admin_close_voting('<SEASON_UUID>');
```

Closing voting does not publish results.

### Publish results

```sql
SELECT public.publish_season_results('<SEASON_UUID>');
```

### View live vote counts

Available to administrators:

```sql
SELECT *
FROM public.admin_vote_results('<SEASON_UUID>');
```

### View public results

```sql
SELECT *
FROM public.public_vote_results
WHERE season_id = '<SEASON_UUID>'
ORDER BY category_id, vote_count DESC;
```

### View ceremony details

```sql
SELECT *
FROM public.season_ceremony
WHERE season_id = '<SEASON_UUID>';
```

---

## 12. Results Visibility

| State | Visibility |
| --- | --- |
| Voting in progress | Live vote counts available to administrators only. |
| Results published | Aggregated results available publicly. |
| Results unpublished | Public results are hidden again. |

Raw `votes` records are not publicly accessible:

- Voters can read their own votes.
- Administrators can read all votes.
- Anonymous users cannot read individual votes.

---

## 13. Tests and CI

Database tests are located in:

`supabase/tests/database/`

Current documented test suite:

- 6 test files.
- 42 pgTAP tests.

Run locally:

```bash
supabase db reset --no-seed
supabase test db
```

GitHub Actions workflow:

`.github/workflows/db-tests.yml`

The workflow runs database tests against a clean database when files under `supabase/**` change.

---

## 14. Security Limitations

The database schema alone does not prevent:

- **Sybil attacks:** multiple accounts can still be created by one person.
- **Automated voting attempts:** rate limiting is required before `cast_vote`.
- **OAuth provider compromise:** authentication provider security is outside the database's control.

Before public production launch, implement CAPTCHA and rate limiting.

See [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md) for backend security details.
