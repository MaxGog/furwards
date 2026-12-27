.PHONY: up frontend down backend db-reset status logs test build dev preview

up:
	docker compose up --build -d

frontend:
	docker compose up --build -d frontend

backend:
	supabase start

down:
	docker compose down

db-reset:
	supabase db reset

status:
	supabase status

logs:
	docker compose logs -f frontend

test:
	supabase test db

dev:
	cd frontend && npm run dev

build:
	cd frontend && npm run build

preview:
	cd frontend && npm run preview
