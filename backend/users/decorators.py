from functools import wraps
from django.http import JsonResponse
from .constants import Roles


def login_required(view_func):
    """Require an active session (user must be logged in)."""
    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if not request.session.get("user_id"):
            return JsonResponse({"error": "Authentication required."}, status=401)
        return view_func(request, *args, **kwargs)
    return wrapper


def require_permission(subject, action):
    """
    Decorator factory. Requires the session user to hold a specific permission.
    Bypasses for Admin role and superusers.
    """
    def decorator(view_func):
        @wraps(view_func)
        def wrapper(request, *args, **kwargs):
            if not request.session.get("user_id"):
                return JsonResponse({"error": "Authentication required."}, status=401)

            # Admin role and superusers bypass all permission checks
            if request.session.get("role") == Roles.ADMIN:
                return view_func(request, *args, **kwargs)

            try:
                from .models import User
                user = User.objects.get(pk=request.session["user_id"])
                if user.is_superuser:
                    return view_func(request, *args, **kwargs)
            except Exception:
                pass

            permissions = request.session.get("permissions", [])
            if not any(p.get("subject") == subject and p.get("action") == action for p in permissions):
                return JsonResponse(
                    {"error": f"Permission denied. Required: {subject}.{action}"},
                    status=403,
                )
            return view_func(request, *args, **kwargs)
        return wrapper
    return decorator
