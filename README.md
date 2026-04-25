# VenueNest — Venue Booking System

Full-stack venue booking platform for MIT Manipal Student Council. Django REST Framework backend with session-based auth and multi-stage approval workflows. Next.js frontend with role-based access control.

---

## Stack

| Layer        | Technology                                                        |
| ------------ | ----------------------------------------------------------------- |
| Backend      | Django 6.0.2 + Django REST Framework 3.16.1                       |
| Frontend     | Next.js 16 (App Router) + TypeScript + Tailwind CSS 4             |
| Database     | SQLite (development) / PostgreSQL (production)                    |
| Auth         | Session-based cookies + CSRF tokens (no JWT)                      |
| Static files | WhiteNoise (served by Gunicorn, no separate static server needed) |
| Prod server  | Gunicorn                                                          |

---

## Project Structure

```
rooombooking/
├── backend/
│   ├── core/              Django project — settings, root URLs, wsgi
│   ├── users/             RBAC: Permission, Role, User, profiles
│   ├── venues/            Venue, BlockedPeriod
│   ├── clubs/             Club, ClubMember (ban/unban, membership)
│   ├── proposals/         Proposal (pending / approve / reject)
│   ├── notifications/     Notification + create_notification() utility
│   ├── bookings/          VenueBooking, BookingApproval, workflows, analytics
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env               ← secrets (gitignored — copy from .env.example)
│   └── .env.example       ← safe template
└── frontend/
    ├── app/               Next.js App Router pages
    ├── components/        Shared React components
    ├── services/          API client layer (axios wrappers per domain)
    ├── hooks/             useAuth, useToast
    ├── lib/               axios instance + CSRF wiring
    ├── .env.local         ← dev env (gitignored — create manually)
    ├── .env.production    ← prod env template (gitignored — set via platform)
    └── next.config.ts
```

---

## Local Development

### Prerequisites

- Python 3.11+
- Node.js 18+ and [pnpm](https://pnpm.io/)
- (Optional) PostgreSQL if not using SQLite

### 1 — Backend

```bash
cd backend

# Create and activate virtualenv
python -m venv venv
source venv/bin/activate    # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env — the defaults work for local dev with SQLite

# Run migrations
python manage.py migrate

# (Optional) Seed sample data
python manage.py seed

# Start dev server
python manage.py runserver
# → http://localhost:8000
# → http://localhost:8000/admin/
```

### 2 — Frontend

```bash
cd frontend

# Install dependencies
pnpm install

# Create local env file
echo "NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1" > .env.local

# Start dev server
pnpm dev
# → http://localhost:3000
```

### Seed accounts (password for all: `VenueNest@2026`)

| Username         | Role           | Notes                                  |
| ---------------- | -------------- | -------------------------------------- |
| `admin`          | Admin          | Full access, bypasses all checks       |
| `club_member`    | ClubMember     | Create bookings and proposals          |
| `ncc_cadet`      | NCC            | NCC bookings (2-stage workflow)        |
| `placement_head` | Placement      | Placement bookings                     |
| `faculty_ad`     | FacultyAdvisor | Stage-0 approver for club bookings     |
| `council_head`   | StudentCouncil | Stage-1 approver for club bookings     |
| `welfare_head`   | StudentWelfare | Approve proposals + mid-chain approver |
| `security_head`  | SecurityHead   | Final approver for all workflows       |

---

## Environment Variables

### Backend (`backend/.env`)

| Variable                         | Default                 | Description                                                                                                                                                                        |
| -------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SECRET_KEY`                     | insecure default        | Django secret key — **must** be changed in production. Generate with: `python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"` |
| `DEBUG`                          | `True`                  | Set `False` in production                                                                                                                                                          |
| `ALLOWED_HOSTS`                  | `localhost,127.0.0.1`   | Comma-separated list of allowed host headers                                                                                                                                       |
| `DB_ENGINE`                      | `sqlite`                | Set `postgresql` for PostgreSQL                                                                                                                                                    |
| `DB_NAME`                        | —                       | PostgreSQL database name                                                                                                                                                           |
| `DB_USER`                        | —                       | PostgreSQL user                                                                                                                                                                    |
| `DB_PASSWORD`                    | —                       | PostgreSQL password                                                                                                                                                                |
| `DB_HOST`                        | `localhost`             | PostgreSQL host                                                                                                                                                                    |
| `DB_PORT`                        | `5432`                  | PostgreSQL port                                                                                                                                                                    |
| `DB_CONN_MAX_AGE`                | `60`                    | Persistent connection lifetime in seconds                                                                                                                                          |
| `CORS_ALLOWED_ORIGINS`           | `http://localhost:3000` | Comma-separated frontend origins                                                                                                                                                   |
| `CORS_ALLOW_ALL_ORIGINS`         | `False`                 | Never set `True` in production                                                                                                                                                     |
| `CSRF_TRUSTED_ORIGINS`           | `http://localhost:3000` | Must match frontend origin exactly (including scheme)                                                                                                                              |
| `SESSION_COOKIE_SECURE`          | `False`                 | Set `True` in production (requires HTTPS) — also controls `CSRF_COOKIE_SECURE`                                                                                                     |
| `SESSION_COOKIE_SAMESITE`        | `Lax`                   | Set `None` only if frontend and backend are on different subdomains and you need cross-site cookies                                                                                |
| `CSRF_COOKIE_SAMESITE`           | `Lax`                   | Same guidance as above                                                                                                                                                             |
| `SECURE_SSL_REDIRECT`            | `False`                 | Set `True` to redirect all HTTP → HTTPS                                                                                                                                            |
| `TRUST_PROXY_HEADERS`            | `False`                 | Set `True` when behind a reverse proxy (Nginx, Caddy) that sets `X-Forwarded-Proto`                                                                                                |
| `SECURE_HSTS_SECONDS`            | `0`                     | Start with `300`, then raise to `31536000` after confirming HTTPS works. **Irreversible once sent to browsers.**                                                                   |
| `SECURE_HSTS_INCLUDE_SUBDOMAINS` | `False`                 | Set `True` once all subdomains support HTTPS                                                                                                                                       |
| `SECURE_HSTS_PRELOAD`            | `False`                 | Only enable after HSTS is confirmed working                                                                                                                                        |

### Frontend (`frontend/.env.local` for dev, platform env vars for prod)

| Variable              | Example                              | Description                                            |
| --------------------- | ------------------------------------ | ------------------------------------------------------ |
| `NEXT_PUBLIC_API_URL` | `https://api.your-domain.com/api/v1` | Full URL to the Django backend API (no trailing slash) |

---

## Production Deployment

### Overview

The recommended production architecture:

```
                 ┌──────────────────────────────────┐
Internet  ──►    │  Reverse Proxy (Nginx / Caddy)   │
                 │  TLS termination                 │
                 └────────────┬───────────┬─────────┘
                              │           │
                 ┌────────────▼──┐   ┌────▼────────────────┐
                 │  Gunicorn     │   │  Next.js (standalone)│
                 │  :8000        │   │  :3000               │
                 └──────┬────────┘   └─────────────────────-┘
                        │
                 ┌──────▼────────┐
                 │  PostgreSQL   │
                 └───────────────┘
```

For simpler deployments, see the PaaS options below.

---

### Option A — VPS / Server (Gunicorn + Nginx)

#### 1. Backend setup

```bash
cd backend

# Install dependencies
pip install -r requirements.txt

# Create production .env
cp .env.example .env
```

Set these values in `.env` for production:

```env
DEBUG=False
SECRET_KEY=<generate a new key>
ALLOWED_HOSTS=api.your-domain.com
DB_ENGINE=postgresql
DB_NAME=swvista
DB_USER=swvista_user
DB_PASSWORD=<strong password>
DB_HOST=localhost
DB_PORT=5432
CORS_ALLOWED_ORIGINS=https://your-domain.com
CSRF_TRUSTED_ORIGINS=https://your-domain.com
SESSION_COOKIE_SECURE=True
SECURE_SSL_REDIRECT=True
TRUST_PROXY_HEADERS=True
SECURE_HSTS_SECONDS=300
```

```bash
# Run migrations
python manage.py migrate

# Collect static files (served by WhiteNoise)
python manage.py collectstatic --no-input

# Create Django superuser
python manage.py createsuperuser

# Start with Gunicorn (adjust workers to 2 × CPU cores + 1)
gunicorn core.wsgi:application \
  --bind 0.0.0.0:8000 \
  --workers 3 \
  --timeout 120 \
  --access-logfile - \
  --error-logfile -
```

#### 2. Frontend setup

```bash
cd frontend

# Set production API URL
echo "NEXT_PUBLIC_API_URL=https://api.your-domain.com/api/v1" > .env.production.local

# Install and build
pnpm install
pnpm build

# Start (standalone output)
node .next/standalone/server.js
# Or set PORT: PORT=3000 node .next/standalone/server.js
```

#### 3. Nginx configuration (example)

```nginx
# Backend API
server {
    listen 443 ssl;
    server_name api.your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/api.your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.your-domain.com/privkey.pem;

    location / {
        proxy_pass         http://127.0.0.1:8000;
        proxy_set_header   Host $host;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}

# Frontend
server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    location / {
        proxy_pass         http://127.0.0.1:3000;
        proxy_set_header   Host $host;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

---

### Option B — PaaS (Railway / Render / Fly.io)

These platforms handle TLS, process management, and scaling automatically.

**Backend (Railway / Render)**

1. Connect your GitHub repo
2. Set build command: `pip install -r requirements.txt && python manage.py collectstatic --no-input && python manage.py migrate`
3. Set start command: `gunicorn core.wsgi:application --bind 0.0.0.0:$PORT --workers 3`
4. Set root directory: `backend`
5. Add all environment variables from the table above (set `DEBUG=False`, `DB_ENGINE=postgresql`, etc.)
6. Attach a PostgreSQL add-on — the platform will inject `DATABASE_URL` or individual `DB_*` vars

**Frontend (Vercel)**

1. Connect your GitHub repo
2. Set root directory: `frontend`
3. Framework preset: Next.js (auto-detected)
4. Add environment variable: `NEXT_PUBLIC_API_URL=https://your-backend-url/api/v1`
5. Deploy

> Vercel sets `NEXT_PUBLIC_API_URL` at build time and inlines it into the JavaScript bundle.
> If you change the backend URL, you must redeploy the frontend.

---

### Production Checklist

Run through this before going live:

- [ ] `DEBUG=False` in backend `.env`
- [ ] `SECRET_KEY` is a fresh, randomly generated 50+ character string
- [ ] `ALLOWED_HOSTS` contains only your actual domain(s)
- [ ] Database is PostgreSQL (not SQLite)
- [ ] `python manage.py collectstatic --no-input` has been run
- [ ] `python manage.py migrate` has been run
- [ ] `SESSION_COOKIE_SECURE=True` (requires HTTPS)
- [ ] `SECURE_SSL_REDIRECT=True`
- [ ] `TRUST_PROXY_HEADERS=True` if behind a reverse proxy
- [ ] `CORS_ALLOWED_ORIGINS` contains only your frontend origin
- [ ] `CORS_ALLOW_ALL_ORIGINS=False`
- [ ] `CSRF_TRUSTED_ORIGINS` matches your frontend origin exactly
- [ ] Django admin password is strong and unique
- [ ] `.env` file is **not** committed to version control
- [ ] Backend `system.log` is writable by the process, or logging is redirected to stdout
- [ ] `SECURE_HSTS_SECONDS` is set (start with `300`, then raise to `31536000`)

---

## Authentication Flow

All state is in a server-side session. CSRF protection is enforced on all writes.

1. `GET /api/v1/auth/csrf/` — sets the `csrftoken` cookie
2. `POST /api/v1/auth/login/` — creates a session; attach `X-CSRFToken` header on all subsequent POST/PUT/DELETE
3. `POST /api/v1/auth/logout/` — destroys the session

Relevant settings:

- `SESSION_COOKIE_HTTPONLY=True` — JS cannot access the session cookie (XSS protection)
- `CSRF_COOKIE_HTTPONLY=False` — JS **must** be able to read the CSRF token to attach it as a header
- `SESSION_COOKIE_SAMESITE=Lax` — cookies are sent on same-site navigation but not third-party requests

---

## Approval Workflows

The approval chain depends on the requester's role:

| Requester        | Stages                                                          |
| ---------------- | --------------------------------------------------------------- |
| `ClubMember`     | FacultyAdvisor → StudentCouncil → StudentWelfare → SecurityHead |
| `NCC`            | StudentWelfare → SecurityHead                                   |
| `Placement`      | StudentWelfare → SecurityHead                                   |
| `StudentWelfare` | SecurityHead only                                               |
| `StudentCouncil` | StudentWelfare → SecurityHead                                   |
| `SecurityHead`   | Auto-approved immediately                                       |

Admin can approve or reject at **any** stage, overriding the full chain.

At the final stage, if a higher-priority approved booking exists at the same venue/time, the lower-priority booking is automatically rejected.
Priority: `1 = club > 2 = NCC > 3 = placement`.

---

## Testing

```bash
cd backend

# Run all tests
python manage.py test

# With test names visible
python manage.py test --verbosity=2

# Single app
python manage.py test bookings
python manage.py test users

# Single class
python manage.py test bookings.tests.ClubApprovalWorkflowTests
```

Tests use an isolated in-memory SQLite database — your development database is never touched.

Current test count: **187 tests** across 6 apps.

---

## API Reference (summary)

### Auth — `/api/v1/auth/`

| Method         | Path                  | Description                 |
| -------------- | --------------------- | --------------------------- |
| GET            | `csrf/`               | Get CSRF cookie             |
| POST           | `login/`              | Login                       |
| POST           | `logout/`             | Logout                      |
| GET            | `me/`                 | Current user                |
| POST           | `register/`           | Register user               |
| GET/POST       | `user/`               | List / create users (admin) |
| GET/PUT/DELETE | `user/<id>/`          | User detail (admin)         |
| POST           | `users/bulk-upload/`  | Bulk upload users via CSV   |
| GET            | `users/csv-template/` | Download user CSV template  |
| GET/POST       | `role/`               | List / create roles         |
| POST           | `map_role_to_user/`   | Assign role to user         |

### Venues — `/api/v1/`

| Method         | Path                    | Description                   |
| -------------- | ----------------------- | ----------------------------- |
| GET/POST       | `venue/`                | List / create venues          |
| GET/PUT/DELETE | `venue/<id>/`           | Venue detail                  |
| POST           | `venue/bulk-upload/`    | Bulk upload venues via CSV    |
| GET/POST       | `blocked-periods/`      | List / create blocked periods |
| DELETE         | `blocked-periods/<id>/` | Delete blocked period         |

### Clubs — `/api/v1/`

| Method         | Path                 | Description               |
| -------------- | -------------------- | ------------------------- |
| GET/POST       | `clubs/`             | List / create clubs       |
| GET/PUT/DELETE | `clubs/<id>/`        | Club detail               |
| POST           | `clubs/<id>/ban/`    | Ban club                  |
| POST           | `clubs/<id>/unban/`  | Unban club                |
| POST           | `clubs/bulk-upload/` | Bulk upload clubs via CSV |

### Bookings — `/api/v1/`

| Method | Path                             | Description                         |
| ------ | -------------------------------- | ----------------------------------- |
| GET    | `booking/my/`                    | Current user's bookings             |
| GET    | `booking/`                       | All bookings (admin/approver roles) |
| POST   | `booking/create/`                | Create booking                      |
| PUT    | `booking/update/<id>/`           | Update booking                      |
| DELETE | `booking/cancel/<id>/`           | Cancel booking                      |
| POST   | `booking-approval/approve/<id>/` | Approve at current stage            |
| POST   | `booking-approval/reject/<id>/`  | Reject booking                      |
| GET    | `booking-approval/pending/`      | Bookings pending your approval      |

### Proposals — `/api/v1/`

| Method   | Path                      | Description                |
| -------- | ------------------------- | -------------------------- |
| GET/POST | `proposals/`              | List / create proposals    |
| GET      | `proposals/all/`          | All proposals (admin only) |
| POST     | `proposals/<id>/approve/` | Approve proposal           |
| POST     | `proposals/<id>/reject/`  | Reject proposal            |
