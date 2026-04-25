from django.urls import path
from .views import (
    VenueListCreateView,
    VenueDetailView,
    VenueBulkUploadView,
    VenueCsvTemplateView,
    BlockedPeriodListCreateView,
    BlockedPeriodDeleteView,
    VenueBlockedPeriodListCreateView,
    VenueBlockedPeriodDeleteView,
)

urlpatterns = [
    path("venue/", VenueListCreateView.as_view()),
    path("venue/<int:pk>/", VenueDetailView.as_view()),
    path("venue/bulk-upload/", VenueBulkUploadView.as_view()),
    path("venue/csv-template/", VenueCsvTemplateView.as_view()),
    path("blocked-periods/", BlockedPeriodListCreateView.as_view()),
    path("blocked-periods/<int:pk>/", BlockedPeriodDeleteView.as_view()),
    path("venue-blocked-periods/", VenueBlockedPeriodListCreateView.as_view()),
    path("venue-blocked-periods/<int:pk>/", VenueBlockedPeriodDeleteView.as_view()),
]
