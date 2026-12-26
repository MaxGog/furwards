.PHONY: up backend frontend down db-reset status logs typegen test

status:
	supabase status

logs:
	docker compose logs -f frontend

typegen:
	supabase gen types typescript --local > src/database.types.ts

test:
	supabase db reset --no-seed && supabase test db