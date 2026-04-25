#!/bin/sh
# entrypoint.sh — runs inside the container before starting Gunicorn.
# Responsibilities:
#   1. Wait for PostgreSQL to become reachable
#   2. Apply Django migrations
#   3. Collect static files
#   4. Hand off to Gunicorn (exec replaces the shell so signals are forwarded)

set -e

# ── 1. Wait for the database ──────────────────────────────────────────────────
echo "[entrypoint] Waiting for database at ${DB_HOST}:${DB_PORT}..."

python - <<'PYEOF'
import os, socket, sys, time

host    = os.getenv("DB_HOST")
port    = int(os.getenv("DB_PORT"))
retries = 30
delay   = 2

for attempt in range(1, retries + 1):
    try:
        with socket.create_connection((host, port), timeout=3):
            print(f"[entrypoint] Database ready (attempt {attempt})")
            sys.exit(0)
    except OSError:
        print(f"[entrypoint] Not ready yet ({attempt}/{retries}), retrying in {delay}s …")
        time.sleep(delay)

print("[entrypoint] ERROR: Database did not become ready in time. Aborting.")
sys.exit(1)
PYEOF

# ── 2. Migrations ─────────────────────────────────────────────────────────────
echo "[entrypoint] Running migrations..."
echo "[entrypoint] Checking for missing migration files..."
python manage.py makemigrations --check --dry-run --noinput
python manage.py migrate --noinput

# ── 3. Static files ───────────────────────────────────────────────────────────
echo "[entrypoint] Collecting static files..."
python manage.py collectstatic --noinput --clear

# ── 4. Start Gunicorn ─────────────────────────────────────────────────────────
echo "[entrypoint] Starting Gunicorn..."
exec gunicorn core.wsgi:application --config /app/gunicorn.conf.py
