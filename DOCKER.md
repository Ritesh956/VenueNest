# Docker Deployment — VenueNest

Production-grade containerisation for the full VenueNest stack.
Two composed services (`web` + `frontend`) connecting to a **shared PostgreSQL instance** already running on the host VM.

| Service               | Internal port | Host port                   |
| --------------------- | ------------- | --------------------------- |
| `web`                 | 8000          | **8050**                    |
| `frontend`            | 3000          | **3050**                    |
| `db` _(shared, host)_ | —             | 5432 _(existing container)_ |

---

## File map

```
rooombooking/
├── docker-compose.yml              Orchestrates web + frontend (no db service — uses shared host postgres)
├── .env.example                    Root-level env template for docker-compose
│
├── backend/
│   ├── Dockerfile                  Multi-stage image build (Python)
│   ├── entrypoint.sh               Container startup script
│   ├── gunicorn.conf.py            Gunicorn worker / logging config
│   └── .dockerignore               Excludes secrets and cache from build context
│
└── frontend/
    ├── Dockerfile                  Multi-stage image build (Node / Next.js)
    └── .dockerignore               Excludes node_modules and build output
```

---

## Quick start

```bash
# 0. (First run only) Create the app database in the shared postgres container
docker exec -it db psql -U postgres -c "CREATE DATABASE swvista;"

# 1. Copy the env template and fill in real values
cp .env.example .env

# 2. Build all images and start the stack
docker compose up --build

# 3. (First run only) Create a Django superuser
docker compose exec web python manage.py createsuperuser

# 4. (First run only) Create the required roles via Django admin
#    http://localhost:8050/admin/
#    Exact role names: Admin, ClubMember, NCC, Placement,
#                      FacultyAdvisor, StudentCouncil, StudentWelfare, SecurityHead
```

| URL                             | Purpose      |
| ------------------------------- | ------------ |
| `http://localhost:3050`         | Frontend app |
| `http://localhost:8050/api/v1/` | Backend API  |
| `http://localhost:8050/admin/`  | Django admin |

---

## Environment variables

Copy `.env.example` to `.env` and set every value marked **required**.
Variables marked with `:?` in `docker-compose.yml` cause compose to **abort immediately** if unset.

### Required

| Variable      | Description                                                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `SECRET_KEY`  | Django secret key. Generate: `python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"` |
| `DB_NAME`     | PostgreSQL database name                                                                                                                  |
| `DB_USER`     | PostgreSQL username                                                                                                                       |
| `DB_PASSWORD` | PostgreSQL password                                                                                                                       |

### Django

| Variable        | Default               | Description                                 |
| --------------- | --------------------- | ------------------------------------------- |
| `DEBUG`         | `False`               | Never `True` in production                  |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Comma-separated hostnames Django will serve |

### Database

| Variable          | Default                | Description                                                                       |
| ----------------- | ---------------------- | --------------------------------------------------------------------------------- |
| `DB_HOST`         | `host.docker.internal` | Hostname of the PostgreSQL server — resolves to the Docker host via `extra_hosts` |
| `DB_PORT`         | `5432`                 | PostgreSQL port                                                                   |
| `DB_CONN_MAX_AGE` | `60`                   | Persistent connection lifetime in seconds                                         |

> `DB_ENGINE` is hardcoded to `postgresql` in `docker-compose.yml`. `DB_HOST` defaults to `host.docker.internal`, which resolves to the VM host where the shared `db` container's port 5432 is published.

### CORS / CSRF

| Variable                 | Default   | Description                                                                 |
| ------------------------ | --------- | --------------------------------------------------------------------------- |
| `CORS_ALLOWED_ORIGINS`   | _(empty)_ | Comma-separated frontend origins — `http://localhost:3050` for local Docker |
| `CORS_ALLOW_ALL_ORIGINS` | `False`   | Never `True` in production                                                  |
| `CSRF_TRUSTED_ORIGINS`   | _(empty)_ | Must match every frontend origin including scheme                           |

### Cookie security

| Variable                  | Default | Description                            |
| ------------------------- | ------- | -------------------------------------- |
| `SESSION_COOKIE_SECURE`   | `False` | Set `True` when serving over HTTPS     |
| `SESSION_COOKIE_SAMESITE` | `Lax`   | `None` only for cross-subdomain setups |
| `CSRF_COOKIE_SAMESITE`    | `Lax`   | Same guidance as above                 |

### HTTPS / proxy hardening

Enable these when the container sits behind a TLS-terminating reverse proxy (Nginx, Caddy, Traefik).

| Variable                         | Default | Description                                                                                         |
| -------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `SECURE_SSL_REDIRECT`            | `False` | Redirect all HTTP → HTTPS at Django level                                                           |
| `TRUST_PROXY_HEADERS`            | `False` | Trust `X-Forwarded-Proto` from upstream proxy                                                       |
| `SECURE_HSTS_SECONDS`            | `0`     | Start with `300`, then `31536000` after confirming HTTPS. **Irreversible once cached by browsers.** |
| `SECURE_HSTS_INCLUDE_SUBDOMAINS` | `False` | Only after all subdomains support HTTPS                                                             |
| `SECURE_HSTS_PRELOAD`            | `False` | Only after full HSTS is confirmed working                                                           |

### Gunicorn tuning

| Variable             | Default           | Description                                     |
| -------------------- | ----------------- | ----------------------------------------------- |
| `GUNICORN_WORKERS`   | `min(2×CPU+1, 9)` | Override worker count (leave blank for auto)    |
| `GUNICORN_LOG_LEVEL` | `info`            | `debug`, `info`, `warning`, `error`, `critical` |

### S3 media storage

These values enable S3-backed media for club logos and user profile pictures. If they are not set, Django falls back to local `MEDIA_ROOT` storage.

| Variable         | Default        | Description                                                      |
| ---------------- | -------------- | ---------------------------------------------------------------- |
| `S3_ACCESS_KEY`  | _(empty)_      | AWS access key for the shared bucket                             |
| `S3_SECRETS_KEY` | _(empty)_      | AWS secret key for the shared bucket                             |
| `S3_REGION`      | _(empty)_      | Bucket region, for example `ap-south-1`                          |
| `S3_BUCKET`      | _(empty)_      | Shared S3 bucket name                                            |
| `S3_PREFIX`      | `rooombooking` | Per-project prefix inside the shared bucket, e.g. `rooombooking` |
| `S3_DEFAULT_ACL` | _(empty)_      | Leave empty for private objects; use `public-read` for public files |
| `S3_QUERYSTRING_AUTH` | `True`     | Sign S3 URLs (required for private objects)                      |
| `S3_URL_EXPIRE_SECONDS` | `3600`   | Signed media URL expiry in seconds                               |

### Frontend (Next.js)

| Variable              | Default                        | Description                                |
| --------------------- | ------------------------------ | ------------------------------------------ |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8050/api/v1` | Backend API URL as seen by the **browser** |

> **Build-time variable.** `NEXT_PUBLIC_*` values are inlined into the JavaScript bundle by `next build`. The image must be rebuilt whenever this value changes. Use the host-reachable URL, not the internal Docker service hostname.

---

## Services

### `web` — Django + Gunicorn

- Built from `./backend/Dockerfile`
- Connects to the shared `db` container on the host via `host.docker.internal:5432` (injected through `extra_hosts: host.docker.internal:host-gateway`)
- On every container start `entrypoint.sh` runs automatically:
  1. TCP-polls `DB_HOST:DB_PORT` (up to 30 × 2 s retries)
  2. `python manage.py migrate --noinput`
  3. `python manage.py collectstatic --noinput --clear`
  4. `exec gunicorn` (replaces the shell — signals forwarded correctly)
- Static files served by WhiteNoise (no separate static server needed)
- Healthcheck: `curl /api/v1/auth/csrf/` every 30 s

### `frontend` — Next.js standalone

- Built from `./frontend/Dockerfile`
- Starts only after `web` is healthy
- `NEXT_PUBLIC_API_URL` is passed as a Docker build argument and compiled into the bundle
- Runs the standalone Node server (`node server.js`) — no Next.js runtime dependency needed
- Healthcheck: `wget` root page every 30 s

---

## Dockerfile architecture

### Backend (`backend/Dockerfile`) — 2 stages

```
┌──────────────────────────────────────────────┐
│  Stage 1 — builder (python:3.12-slim)         │
│                                              │
│  apt: gcc, libpq-dev  (compile-time only)    │
│  python -m venv /opt/venv                    │
│  pip install -r requirements.txt             │
└─────────────────────┬────────────────────────┘
                      │  COPY --from=builder /opt/venv
┌─────────────────────▼────────────────────────┐
│  Stage 2 — runtime (python:3.12-slim)         │
│                                              │
│  apt: libpq5, libjpeg62-turbo, zlib1g, curl  │
│  addgroup/adduser django  (non-root)         │
│  COPY --chown=django:django . /app           │
│  USER django                                 │
│  EXPOSE 8000                                 │
│  ENTRYPOINT ["/app/entrypoint.sh"]           │
└──────────────────────────────────────────────┘
```

Key decisions:

- **No root process** — the `django` system user owns `/app` and runs Gunicorn
- **No secrets in the image** — `.env` is excluded via `.dockerignore`; all config enters via environment variables at runtime
- **Compiler-free runtime** — `gcc` and `libpq-dev` exist only in the builder stage and are never present in the shipped image
- **`exec` handoff** — `entrypoint.sh` ends with `exec gunicorn`, making Gunicorn PID 1 so `SIGTERM` from `docker stop` triggers a graceful shutdown

### Frontend (`frontend/Dockerfile`) — 3 stages

```
┌──────────────────────────────────────────────┐
│  Stage 1 — deps (node:22-alpine)              │
│                                              │
│  corepack enable  (activates pnpm)           │
│  pnpm install --frozen-lockfile              │
└─────────────────────┬────────────────────────┘
                      │  COPY --from=deps node_modules
┌─────────────────────▼────────────────────────┐
│  Stage 2 — builder (node:22-alpine)           │
│                                              │
│  ARG NEXT_PUBLIC_API_URL → ENV (baked in)    │
│  pnpm build  →  .next/standalone/            │
└─────────────────────┬────────────────────────┘
         COPY standalone + static + public
┌─────────────────────▼────────────────────────┐
│  Stage 3 — runner (node:22-alpine)            │
│                                              │
│  addgroup/adduser nextjs  (non-root)         │
│  COPY .next/standalone  →  /app              │
│  COPY .next/static      →  /app/.next/static │
│  COPY public            →  /app/public       │
│  USER nextjs                                 │
│  EXPOSE 3000                                 │
│  CMD ["node", "server.js"]                   │
└──────────────────────────────────────────────┘
```

Key decisions:

- **3 stages** — `node_modules` (stage 1) and the full source tree (stage 2) are never present in the shipped image; only the standalone output is copied
- **Standalone output** — `next.config.ts` sets `output: "standalone"` which produces a self-contained server with only the files needed to run; image size is dramatically smaller than a full Next.js install
- **Build-arg injection** — `NEXT_PUBLIC_API_URL` is declared as a Docker `ARG` and set as `ENV` before `pnpm build` so Next.js inlines it at compile time
- **Same non-root pattern** — the `nextjs` system user owns `/app`

---

## Gunicorn config (`backend/gunicorn.conf.py`)

| Setting                  | Value             | Notes                                                        |
| ------------------------ | ----------------- | ------------------------------------------------------------ |
| `bind`                   | `0.0.0.0:8000`    | All interfaces, internal port                                |
| `workers`                | `min(2×CPU+1, 9)` | Overridable via `GUNICORN_WORKERS`                           |
| `worker_class`           | `sync`            | Standard synchronous workers                                 |
| `worker_tmp_dir`         | `/dev/shm`        | RAM-backed tmpfs — avoids disk I/O for heartbeat             |
| `timeout`                | `120 s`           | Worker killed if silent longer than this                     |
| `graceful_timeout`       | `30 s`            | Time to finish in-flight requests on SIGTERM                 |
| `keepalive`              | `5 s`             | Persistent connection idle time                              |
| `max_requests`           | `1000`            | Workers recycled periodically to guard against memory leaks  |
| `max_requests_jitter`    | `100`             | Random offset prevents all workers restarting simultaneously |
| `accesslog` / `errorlog` | `"-"`             | stdout / stderr — captured by Docker logging                 |

---

## Common operations

```bash
# Start the full stack (detached)
docker compose up -d --build

# Stop gracefully
docker compose down

# Stop and wipe all data volumes (destructive)
docker compose down -v

# Follow logs for all services
docker compose logs -f

# Follow logs for a specific service
docker compose logs -f web
docker compose logs -f frontend
docker compose logs -f db

# Open a shell inside a running container
docker compose exec web sh
docker compose exec frontend sh

# Run a Django management command
docker compose exec web python manage.py <command>
docker compose exec web python manage.py seed

# Check container health status
docker compose ps

# Force rebuild a single service (e.g. after dependency changes)
docker compose build --no-cache web
docker compose build --no-cache frontend
docker compose up -d web
docker compose up -d frontend
```

> **Rebuilding the frontend after changing `NEXT_PUBLIC_API_URL`:**
> This variable is baked in at build time. Change the value in `.env`, then run:
>
> ```bash
> docker compose build --no-cache frontend
> docker compose up -d frontend
> ```

---

## Networks

`web` and `frontend` are both attached to the existing external Docker network `webnet`.

| Service    | Networks |
| ---------- | -------- |
| `web`      | `webnet` |
| `frontend` | `webnet` |

This means:

- `frontend` reaches `web` by the hostname `web` over `webnet` (available for SSR / server-side API calls)
- `web` reaches the **host** postgres via `host.docker.internal` — not through `webnet`; the `extra_hosts` entry maps `host.docker.internal` to the Docker bridge gateway IP at runtime

Because `webnet` is marked `external: true`, Compose will reuse that pre-existing network and will not create a new project-scoped network.

---

## Volumes

| Volume         | Mount              | Purpose                                |
| -------------- | ------------------ | -------------------------------------- |
| `static_files` | `/app/staticfiles` | WhiteNoise-served Django static assets |
| `media_files`  | `/app/media`       | User-uploaded files                    |

The database is managed by the shared `db` container on the host — its data is not part of this compose stack.
Both `web` and `frontend` are otherwise stateless.

To back up the app database from the VM (outside compose):

```bash
docker exec db pg_dump -U postgres swvista > backup.sql
```

To restore:

```bash
docker exec -i db psql -U postgres swvista < backup.sql
```

---

## Production hardening checklist

Before going live, verify every item:

**Backend**

- [ ] `SECRET_KEY` is a freshly generated 50+ character random string (never the insecure default)
- [ ] `DEBUG=False`
- [ ] `ALLOWED_HOSTS` contains only your actual public domain(s)
- [ ] `CORS_ALLOWED_ORIGINS` contains only your frontend origin — **not** a wildcard
- [ ] `CORS_ALLOW_ALL_ORIGINS=False`
- [ ] `CSRF_TRUSTED_ORIGINS` matches your frontend origin exactly (include scheme)
- [ ] `SESSION_COOKIE_SECURE=True` (requires HTTPS)
- [ ] `SECURE_SSL_REDIRECT=True`
- [ ] `TRUST_PROXY_HEADERS=True` (assuming a reverse proxy handles TLS)
- [ ] `SECURE_HSTS_SECONDS` is set — start with `300`, raise to `31536000` once HTTPS is confirmed end-to-end
- [ ] `DB_PASSWORD` is strong and unique — not the `.env.example` placeholder
- [ ] The shared `db` container only accepts connections from trusted hosts (check `pg_hba.conf` if needed)

**Frontend**

- [ ] `NEXT_PUBLIC_API_URL` points to the production backend URL (e.g. `https://api.your-domain.com/api/v1`)
- [ ] Image was rebuilt after updating `NEXT_PUBLIC_API_URL`

**General**

- [ ] `.env` is gitignored and never committed
- [ ] Both containers run as non-root users (baked into their Dockerfiles)
- [ ] A reverse proxy (Nginx / Caddy) terminates TLS in front of ports 8050 and 3050

---

## Troubleshooting

### Backend container exits immediately

```bash
docker compose logs web
```

| Symptom in logs                 | Fix                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------- | ------------------ |
| `DB_NAME is required`           | Missing or unset variable in `.env`                                                     |
| `Database did not become ready` | Shared `db` container is not reachable — run `docker ps                                 | grep db` on the VM |
| `No module named 'core'`        | Build context wrong — make sure you run `docker compose` from the repo root             |
| `permission denied`             | `entrypoint.sh` missing execute bit — the Dockerfile sets it, rebuild with `--no-cache` |

### Migrations not applying

```bash
docker compose exec web python manage.py showmigrations
docker compose exec web python manage.py migrate --noinput
```

### Backend static files returning 404

Static files are collected into `/app/staticfiles` at startup and served by WhiteNoise. If you see 404s:

```bash
docker compose exec web python manage.py collectstatic --noinput --clear
docker compose restart web
```

### Database connection refused

The `web` container connects to the shared postgres via `host.docker.internal:5432`. The entrypoint TCP check retries up to 30 times before aborting. If you see connection errors:

```bash
# Verify the shared postgres container is up on the VM
docker ps | grep db

# Verify port 5432 is reachable from inside the web container
docker compose exec web python -c "import socket; socket.create_connection(('host.docker.internal', 5432), 3); print('OK')"

# Check that the database exists
docker exec db psql -U postgres -c "\l" | grep swvista
```

Common causes:

| Symptom                             | Fix                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `connection refused`                | Shared `db` container is not running — start it on the VM: `docker start db`            |
| `database "swvista" does not exist` | Create it: `docker exec -it db psql -U postgres -c "CREATE DATABASE swvista;"`          |
| `password authentication failed`    | `DB_USER` / `DB_PASSWORD` in `.env` do not match the credentials in the shared postgres |

### Frontend shows wrong API URL / CORS errors

`NEXT_PUBLIC_API_URL` is compiled into the bundle and cannot be changed at runtime. Verify the value that was used at build time:

```bash
# Print the compiled-in API URL
docker compose exec frontend node -e "console.log(process.env.NEXT_PUBLIC_API_URL || 'not set as runtime env')"
```

If it's wrong, update `.env` and rebuild:

```bash
docker compose build --no-cache frontend
docker compose up -d frontend
```

Also verify that `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` on the backend include the origin the browser sees when accessing the frontend (e.g. `http://localhost:3050` for local Docker).

### Frontend container fails to start

```bash
docker compose logs frontend
```

| Symptom in logs                       | Fix                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `Cannot find module '/app/server.js'` | Standalone build did not complete — check stage 2 build logs: `docker compose build frontend` |
| `Error: ENOENT public/`               | `public/` was not copied — rebuild with `--no-cache`                                          |
| Healthcheck failing                   | App still booting — increase `start_period` or check for JS runtime errors in logs            |
