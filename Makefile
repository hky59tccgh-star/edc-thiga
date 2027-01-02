.PHONY: setup dev-backend dev-frontend dev-mcp lint test-backend test-frontend coverage check finops git-install git-check git-doctor benchmark clean-db

setup:
	cd backend && uv sync
	cd client && pnpm install

dev-backend:
	cd backend && uv run uvicorn pulsepo.api.app:app --reload --port 8000

dev-frontend:
	cd client && pnpm dev

dev-mcp:
	cd backend && uv run python -m pulsepo.mcp_server

lint:
	cd backend && uv run ruff check src tests
	cd client && pnpm lint

test-backend:
	cd backend && uv run pytest -v

test-frontend:
	cd client && pnpm lint && pnpm typecheck && pnpm test && pnpm build

coverage:
	python3 scripts/coverage_by_layer.py
	cd client && pnpm test:coverage

check:
	python3 scripts/check_repo.py

finops:
	python3 scripts/finops_audit.py

git-install:
	python3 scripts/git_main.py install

git-check:
	python3 scripts/git_main.py check

git-doctor:
	python3 scripts/git_main.py doctor

benchmark:
	cd backend && uv run python ../evals/generate_synthetic_data.py
	cd backend && uv run python ../evals/run_benchmark.py

clean-db:
	rm -f data/pulsepo.db data/pulsepo.db-wal data/pulsepo.db-shm
