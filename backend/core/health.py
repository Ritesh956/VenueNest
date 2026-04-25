from datetime import datetime, timezone
from time import perf_counter, monotonic

from django import get_version as get_django_version
from django.conf import settings
from django.core.cache import caches
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.http import JsonResponse


PROCESS_STARTED_MONOTONIC = monotonic()


def _utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def _uptime_seconds():
    return round(monotonic() - PROCESS_STARTED_MONOTONIC, 3)


def _database_check():
    start = perf_counter()
    try:
        connection.ensure_connection()
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()

        latency_ms = round((perf_counter() - start) * 1000, 2)
        return {
            "status": "ok",
            "latency_ms": latency_ms,
            "engine": settings.DATABASES["default"].get("ENGINE"),
        }
    except Exception as exc:
        return {
            "status": "fail",
            "error": str(exc),
        }


def _cache_check():
    cache = caches["default"]
    key = "healthcheck:ping"
    value = "pong"
    try:
        cache.set(key, value, timeout=5)
        got = cache.get(key)
        cache.delete(key)
        if got != value:
            return {
                "status": "fail",
                "error": "Cache read/write mismatch",
            }
        return {
            "status": "ok",
            "backend": f"{cache.__class__.__module__}.{cache.__class__.__name__}",
        }
    except Exception as exc:
        return {
            "status": "fail",
            "error": str(exc),
        }


def _migration_check():
    try:
        executor = MigrationExecutor(connection)
        targets = executor.loader.graph.leaf_nodes()
        pending = len(executor.migration_plan(targets))
        return {
            "status": "ok" if pending == 0 else "warning",
            "pending_migrations": pending,
        }
    except Exception as exc:
        return {
            "status": "fail",
            "error": str(exc),
        }


def _base_payload():
    return {
        "service": "swvista-backend",
        "timestamp": _utc_now_iso(),
        "uptime_seconds": _uptime_seconds(),
        "version": {
            "django": get_django_version(),
        },
        "environment": {
            "debug": settings.DEBUG,
            "timezone": settings.TIME_ZONE,
        },
    }


def liveness(request):
    payload = {
        "status": "ok",
        "service": "swvista-backend",
        "timestamp": _utc_now_iso(),
        "uptime_seconds": _uptime_seconds(),
    }
    return JsonResponse(payload, status=200)


def readiness(request):
    db = _database_check()
    migration = _migration_check()

    checks = {
        "database": db,
        "migrations": migration,
    }

    healthy = db["status"] == "ok"
    degraded = migration["status"] == "warning"

    if healthy and not degraded:
        status_text = "healthy"
        status_code = 200
    elif healthy and degraded:
        status_text = "degraded"
        status_code = 200
    else:
        status_text = "unhealthy"
        status_code = 503

    payload = {
        **_base_payload(),
        "status": status_text,
        "checks": checks,
    }
    return JsonResponse(payload, status=status_code)


def detailed_health(request):
    db = _database_check()
    cache = _cache_check()
    migration = _migration_check()

    checks = {
        "database": db,
        "cache": cache,
        "migrations": migration,
    }

    critical_failed = db["status"] == "fail"
    warning_present = migration["status"] == "warning"
    non_critical_failed = cache["status"] == "fail"

    if critical_failed:
        status_text = "unhealthy"
        status_code = 503
    elif warning_present or non_critical_failed:
        status_text = "degraded"
        status_code = 200
    else:
        status_text = "healthy"
        status_code = 200

    payload = {
        **_base_payload(),
        "status": status_text,
        "checks": checks,
    }
    return JsonResponse(payload, status=status_code)
