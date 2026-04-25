from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from .health import detailed_health, liveness, readiness

# Everything except auth is mounted at api/v1/ directly, with each app's
# urls.py providing the resource-name prefix (e.g. "clubs/", "venue/", etc.)
urlpatterns = [
    path("", detailed_health),
    path("healthz", liveness),
    path("readyz", readiness),
    path("admin/", admin.site.urls),
    path("api/v1/auth/", include("users.urls")),
    path("api/v1/", include("venues.urls")),
    path("api/v1/", include("clubs.urls")),
    path("api/v1/", include("proposals.urls")),
    path("api/v1/", include("notifications.urls")),
    path("api/v1/", include("bookings.urls")),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
