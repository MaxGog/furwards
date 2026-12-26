-- Furwards: bootstrap extensions required by migrations and tests.
--
-- pgTAP is installed here (not in supabase/tests/) because
-- `supabase test db` runs pg_prove on every *.sql under
-- supabase/tests/database/, and a setup file without plan(...) is
-- treated as a broken TAP test. Installing the extension in a
-- migration guarantees it exists before any test runs.
--
-- CREATE EXTENSION IF NOT EXISTS is idempotent and harmless in
-- production: it does not run any tests, it only makes the
-- `extensions.pgtap`-style helpers available.

create extension if not exists pgcrypto  with schema extensions;
create extension if not exists pgtap     with schema extensions;