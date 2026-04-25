from django.urls import path
from .views import (
    NotificationListView,
    MarkNotificationReadView,
    ClearAllNotificationsView,
    ImportantDashboardMessageListView,
    AdminImportantDashboardMessageView,
    AdminImportantDashboardMessageDetailView,
)

urlpatterns = [
    path("notifications/", NotificationListView.as_view()),
    path("notifications/<int:pk>/read/", MarkNotificationReadView.as_view()),
    path("notifications/clear-all/", ClearAllNotificationsView.as_view()),
    path("dashboard-important-messages/", ImportantDashboardMessageListView.as_view()),
    path("admin/dashboard-important-messages/", AdminImportantDashboardMessageView.as_view()),
    path("admin/dashboard-important-messages/<int:pk>/", AdminImportantDashboardMessageDetailView.as_view()),
]
