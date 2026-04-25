"""
Gunicorn configuration for VenueNest backend.

Override any value with the matching GUNICORN_* environment variable, or by
mounting a custom config file at build/run time.
"""

import multiprocessing
import os

# ── Binding ───────────────────────────────────────────────────────────────────
bind = "0.0.0.0:8000"

# ── Workers ───────────────────────────────────────────────────────────────────
# Formula: 2 × CPU_COUNT + 1 is a well-established starting point for
# synchronous workers.  Cap at 9 to avoid runaway memory usage on large boxes.
_default_workers = min(2 * multiprocessing.cpu_count() + 1, 9)
workers = int(os.getenv("GUNICORN_WORKERS", _default_workers))
worker_class = "sync"

# RAM-backed tmpfs for the worker heartbeat file — avoids disk I/O.
worker_tmp_dir = "/dev/shm"

# ── Timeouts ──────────────────────────────────────────────────────────────────
timeout          = 120   # Kill worker if silent for this many seconds
graceful_timeout = 30    # Seconds to finish in-flight requests on SIGTERM
keepalive        = 5     # Keep-alive connections between requests

# ── Requests ──────────────────────────────────────────────────────────────────
# Recycle workers periodically to guard against slow memory leaks.
max_requests        = 1000
max_requests_jitter = 100   # Random jitter prevents all workers restarting at once

# ── Logging ───────────────────────────────────────────────────────────────────
# Log to stdout/stderr so Docker / the container runtime captures everything.
accesslog  = "-"
errorlog   = "-"
loglevel   = os.getenv("GUNICORN_LOG_LEVEL", "info")
access_log_format = '%(h)s %(l)s %(u)s %(t)s "%(r)s" %(s)s %(b)s "%(f)s" "%(a)s" %(D)sµs'

# ── Security ──────────────────────────────────────────────────────────────────
# Trust X-Forwarded-For from any upstream proxy (set to a specific IP in prod).
forwarded_allow_ips = os.getenv("FORWARDED_ALLOW_IPS", "*")
