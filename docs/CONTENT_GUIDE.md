# Furwards Content Guide

This document explains how to manage Furwards content: seasons, categories, nominees, fursona profiles, links and media.

**The admin panel is the primary content management interface.** Use SQL for advanced operations and JSON only as a fallback when Supabase is not configured.

Related documentation:

- [DATABASE.md](./DATABASE.md)
- [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)

---

## 1. Content Management Methods

| Method | Location | Use |
| --- | --- | --- |
| Admin panel | `/#/admin` | Primary method. Validated operations with audit logging. |
| SQL Editor | Supabase Studio → SQL Editor | Initial admin setup, bulk imports and recovery. |
| JSON | `frontend/public/data/` | Frontend fallback without a backend. Voting is unavailable. |

**Important:** Use one data source per season. Do not mix JSON and database records for the same season.

---

## 2. Admin Panel

Open `http://localhost:5173/#/admin` (Vite) or `http://localhost:8080/#/admin` (Docker).

### Access

1. Sign in with an existing email and password.
2. If the account does not exist, register through the public website first.
3. Assign the `admin` role through the SQL Editor (one-time operation):

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE id = (
  SELECT id FROM auth.users
  WHERE email = 'your@email.com'
);
```

If the profile role protection trigger blocks this operation, use the initial administrator setup procedure described in [DATABASE.md](./DATABASE.md).

After assigning the role, return to `/#/admin` and refresh the page.

### Create a season

1. Open `/#/admin`.
2. Use the **Create Season** form.
3. Enter the year, slug, title and description.
4. Save the season.

New seasons are created with `draft` status and are not publicly visible.

Select a season to open `/#/admin/seasons/:seasonId`.

### Edit a season

The season editor provides the following fields:

| Field | Description |
| --- | --- |
| Title | Displayed in the hero section and results page. |
| Status | `draft`, `nominations`, `voting`, `completed` or `archived`. |
| Description | Season description. |
| Voting start / end | Voting period (`datetime-local`). |
| Ceremony type | `online`, `offline` or `hybrid`. |
| Venue name | Event venue or stream name. |
| Address / city / country | Physical venue details. Country uses ISO 3166-1 alpha-2. |
| Venue URL | Venue or stream link. |
| Ceremony start / end | Ceremony schedule, independent of the voting period. |

When `status = 'voting'`, `voting_ends_at` is required.

Changes are recorded in `admin_audit_log`.

### Create a category

On the season management page (`/#/admin/seasons/:seasonId`), use the **Add Category** form.

| Field | Description |
| --- | --- |
| Title | Category display name. |
| Slug | Unique within the season, e.g. `best-streamer`. |
| Icon | Emoji or text identifier. |
| Sort order | Display order (`sort_order`). |
| Description | Nomination criteria. |
| Banner URL | Optional category banner or cover image. |

Categories are displayed by `sort_order`.

Inactive categories (`is_active = false`) are hidden from public pages and cannot receive votes.

### Create a fursona

Open the **Fursonas** tab and use the **Create Fursona** form.

| Field | Description |
| --- | --- |
| Slug | Globally unique identifier. |
| Display name | Name shown on the profile and nominee card. |
| Owner name | Character creator (optional). |
| Avatar URL | Profile image. |
| Short bio | Description shown on nominee cards. |
| Banner URL | Optional profile cover. |
| Profile URL | External profile link. |

Fursona profiles are reusable across seasons and categories. Do not create duplicates for each new season.

### Add a nominee

1. Open the relevant season at `/#/admin/seasons/:seasonId`.
2. Expand the relevant category.
3. Select a fursona from the autocomplete list.
4. Set its display order.
5. Optionally add a nomination note.

New nominees are created with `is_approved = false`. They are hidden from public pages and cannot receive votes until approved.

Available actions:

- **Approve:** sets `is_approved = true`.
- **Unapprove:** sets `is_approved = false`.
- **Delete:** removes the nominee if no votes exist.

Deleting a nominee with votes is blocked by the database.

### Open voting

Use the season editor to set:

- `status = voting`
- `voting_starts_at`
- `voting_ends_at`

Alternatively, use the dedicated voting control if available in the admin interface.

The backend validates:

- Season status and voting period.
- Category activity.
- Nominee approval.
- Nominee and category ownership.

Keep `results_published_at = NULL` until results are published.

### Close voting and publish results

Closing voting and publishing results are separate actions.

- **Close voting:** changes the season status to `completed`.
- **Publish results:** sets `results_published_at` and makes aggregated results publicly available.

The publication preview is available at `/#/admin/seasons/:seasonId/publish`.

It displays live vote statistics to administrators. Use **Publish Results** to call `publish_season_results()`.

Published results are available through `public_vote_results` and the public results page.

Publication is allowed for seasons in `voting` or `completed` status. Repeated publication calls preserve the original publication timestamp.

### Season administration RPCs

The following operations are available through administrative RPCs:

| Function | Purpose |
| --- | --- |
| `admin_open_voting(uuid, integer)` | Opens voting for a specified number of days. |
| `admin_close_voting(uuid)` | Closes voting without publishing results. |
| `admin_archive_season(uuid)` | Archives a voting or completed season. |
| `admin_unpublish_results(uuid)` | Hides previously published results. |
| `publish_season_results(uuid)` | Publishes results. |

Opening voting automatically closes any other season currently in `voting` status.

### Audit log

Administrative write operations are recorded in `admin_audit_log`.

Inspect recent actions through SQL:

```sql
SELECT
  actor_id,
  action,
  entity_type,
  entity_id,
  payload,
  created_at
FROM public.admin_audit_log
ORDER BY created_at DESC
LIMIT 50;
```

Common actions include:

- `season.create`
- `season.update`
- `season.open_voting`
- `season.close_voting`
- `season.auto_closed`
- `season.archive`
- `season.publish`
- `season.unpublish`
- `category.create`
- `category.update`
- `nominee.create`
- `nominee.approve`
- `nominee.unapprove`
- `nominee.delete`
- `fursona.create`
- `fursona.update`

The admin panel does not currently include an audit log viewer.

---

## 3. Pre-Publication Checklist

Before opening voting, verify:

- [ ] All required categories are active (`is_active = true`).
- [ ] All nominees are approved (`is_approved = true`).
- [ ] Voting start and end timestamps are correct.
- [ ] The season status is `voting`.
- [ ] `results_published_at IS NULL`.
- [ ] Database tests pass if the schema has changed.
- [ ] CAPTCHA and rate limiting are configured for production.

### Nominee review

Check each nominee for:

- **Links:** valid HTTPS URLs, accessible pages and no broken links.
- **Avatar:** sufficient resolution and a suitable image.
- **Permission:** artwork and images are used with the rights holder's permission.
- **Duplicates:** no duplicate fursona entries within a category.
- **Eligibility:** the nominee matches the category criteria.
- **Content:** names, descriptions and images are appropriate for the platform.

---

## 4. SQL Editor

Use Supabase Studio → SQL Editor for advanced operations, bulk imports and recovery.

### Create a season

```sql
INSERT INTO public.seasons (
  year,
  title,
  slug,
  description,
  status
)
VALUES (
  2027,
  'CLAY AWARDS 2027',
  '2027',
  '2027 Awards',
  'draft'
)
RETURNING id;
```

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
  'https://<project>.supabase.co/storage/v1/object/public/furwards-media/categories/furry-streamer.webp',
  40,
  true
)
RETURNING id;
```

### Create a fursona and nominee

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

Use the returned fursona UUID:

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

Approve nominees through `admin_set_nominee_approved()` when possible.

**Note:** Direct SQL operations do not automatically write to `admin_audit_log`. Use administrative RPCs for operations that must be audited.

### Open voting

Preferred method:

```sql
SELECT public.admin_open_voting('<SEASON_UUID>', 7);
```

This opens voting for seven days and automatically closes any other active voting season.

### Close voting

```sql
SELECT public.admin_close_voting('<SEASON_UUID>');
```

### Publish results

```sql
SELECT public.publish_season_results('<SEASON_UUID>');
```

### View live statistics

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

---

## 5. Media Storage

All public media is stored in the Supabase Storage bucket:

`furwards-media`

Configuration:

- Public read access.
- Upload, update and delete restricted to administrators.
- Maximum file size: `10 MiB`.
- Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`, `image/gif`.

Store the public object URL in database records.

### Uploading files

The admin panel does not currently include a media uploader.

Upload files manually:

1. Open Supabase Studio.
2. Go to **Storage → furwards-media**.
3. Upload the image.
4. Copy its public URL.
5. Paste the URL into the relevant admin form (`avatar_url` or `banner_url`).

A dedicated uploader with previews and upload progress is planned.

Private media requires a separate private bucket and signed URLs. This is not currently configured.

---

## 6. JSON Fallback

When `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is not configured, the public frontend loads fallback JSON from `frontend/public/data/`.

**Voting is unavailable in this mode.** Authentication, result publication and admin functionality also require Supabase.

### Files

| File | Purpose |
| --- | --- |
| `frontend/public/data/site.json` | Branding, slogan, description, team and contacts. |
| `frontend/public/data/years.json` | Active season (`activeYear`) and available years. |
| `frontend/public/data/years/<year>.json` | Season information, categories and nominees. |

### Category format

```json
{
  "id": "best-streamer",
  "title": "Streamer of the Year",
  "description": "The most outstanding streamer of the season",
  "nominees": []
}
```

- `id`: stable unique identifier.
- `title`: category name.
- `description`: category description.
- Array order determines display order.

### Nominee format

```json
{
  "id": "grinya",
  "name": "Grinya",
  "ownerName": "Character creator",
  "description": "Short description",
  "image": "./assets/images/2026/nominees/grinya.webp",
  "imageAlt": "Grinya nominee banner",
  "profileUrl": "https://t.me/grinya"
}
```

- `id`: stable identifier unique within the category.
- `name`: required display name.
- `image`: optional image path. If empty, the card displays initials.
- `profileUrl`: external HTTPS profile link.

### Sponsors and team

- `sponsor` in `frontend/public/data/years/<year>.json` contains `name`, `image` and `imageAlt`.
- `credits` in `frontend/public/data/site.json` is an array of `{ role, name, url }` objects.

### Images

Current asset locations:

- Nominee banners: `frontend/public/assets/images/2026/nominees/`
- Logo: `frontend/public/assets/images/2026/clay-awards-logo.webp`

Public assets are served from the site root (for example `/assets/images/...`). Existing JSON records may continue to use `./assets/...` paths while the app is hosted at the domain root.

### Fallback limitations

JSON mode does not support:

- Voting.
- Authentication.
- Result publication.
- Admin panel operations.

When the Vite Supabase environment variables are configured, the frontend loads season data from Supabase instead of JSON.

---

## 7. Common Errors

| Error | Cause | Resolution |
| --- | --- | --- |
| `23505` on `nominees` | Fursona already exists in the category. | Reuse the existing nominee. |
| `23505` on `votes` | User has already voted in this category. | Votes are immutable. |
| `22023` on `cast_vote` | Category inactive or nominee unapproved. | Check `is_active` and `is_approved`. |
| `55000` on `cast_vote` | Season is not voting or voting window has ended. | Check season status and timestamps. |
| `22023` on `admin_update_season` | Voting status set without an end time. | Set `voting_ends_at`. |
| `23503` on delete | Entity has existing votes. | Archive the season instead of deleting it. |
| `P0001` on profile update | Unauthorized role change. | Use the initial admin setup procedure. |
| Empty `public_vote_results` | Results have not been published. | Call `publish_season_results()`. |
| `permission denied for function cast_vote` | Request made without authentication. | Sign in before voting. |
| `Administrator access required` | Non-admin user called an admin RPC. | Assign the `admin` role. |
| `PGRST116` on public site | No season matches the active season query. | Create a season and set an appropriate status. |

---

## 8. Related Documentation

| Document | Contents |
| --- | --- |
| [DATABASE.md](./DATABASE.md) | Database schema, relationships and Supabase setup. |
| [BACKEND_IMPLEMENTATION.md](./BACKEND_IMPLEMENTATION.md) | Voting model, RLS, RPC and audit logging. |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Application architecture and import rules. |
| [SECURITY.md](../SECURITY.md) | Security requirements and secrets management. |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Contribution guidelines. |

---

## 9. Planned Features

- Admin media uploader with previews and progress.
- Fursona profile page (`#fursona/:slug`) with full bio, social links and gallery.
- Audit log viewer in the admin panel.
- Admin deletion controls for seasons and categories.
- CSV import and export.
- CAPTCHA and rate limiting for `cast_vote`.

For the features not listed above (media upload, public fursona profile pages, and an audit-log viewer), use Supabase Studio or the SQL/Storage tools documented here until a dedicated React interface is added.
