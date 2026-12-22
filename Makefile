.PHONY: up backend frontend down db-reset

up: backend
	docker compose up --build

backend:
	supabase start

frontend:
	docker compose up --build

down:
	docker compose down
	supabase stop

db-reset:
	supabase db reset
