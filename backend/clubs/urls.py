from django.urls import path
from .views import (
    PublicClubListView,
    ClubListCreateView,
    ClubDetailView,
    ClubMyDetailView,
    AddMemberView,
    RemoveMemberView,
    BanClubView,
    UnbanClubView,
    BannedClubListView,
    ClubBulkUploadView,
    ClubCsvTemplateView,
)

urlpatterns = [
    path("clubs/public/", PublicClubListView.as_view()),
    path("clubs/", ClubListCreateView.as_view()),
    path("clubs/my/", ClubMyDetailView.as_view()),
    path("clubs/banned/", BannedClubListView.as_view()),
    path("clubs/bulk-upload/", ClubBulkUploadView.as_view()),
    path("clubs/csv-template/", ClubCsvTemplateView.as_view()),
    path("clubs/create/", ClubListCreateView.as_view()),
    path("clubs/<int:pk>/", ClubDetailView.as_view()),
    path("clubs/<int:pk>/members/add/", AddMemberView.as_view()),
    path("clubs/<int:pk>/members/remove/<int:user_id>/", RemoveMemberView.as_view()),
    path("clubs/<int:pk>/ban/", BanClubView.as_view()),
    path("clubs/<int:pk>/unban/", UnbanClubView.as_view()),
]
