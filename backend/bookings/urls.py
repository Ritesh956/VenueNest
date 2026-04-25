from django.urls import path
from .views import (
    MyBookingsView,
    AllBookingsView,
    BookingDetailView,
    CreateBookingView,
    UpdateBookingView,
    CancelBookingView,
    AdminDeleteApprovedBookingView,
    ChangeBookingVenueView,
    ApproveBookingView,
    RejectBookingView,
    RequestEquipmentRevisionView,
    PendingApprovalsView,
    ApprovalHistoryView,
    ApprovedByMeBookingsView,
    AnalyticsView,
    BookingScheduleView,
)

urlpatterns = [
    # Bookings
    path("booking/my/", MyBookingsView.as_view()),
    path("booking/schedule/", BookingScheduleView.as_view()),
    path("booking/", AllBookingsView.as_view()),
    path("booking/<int:pk>/", BookingDetailView.as_view()),
    path("booking/create/", CreateBookingView.as_view()),
    path("booking/update/<int:pk>/", UpdateBookingView.as_view()),
    path("booking/cancel/<int:pk>/", CancelBookingView.as_view()),
    path("booking/delete-approved/<int:pk>/", AdminDeleteApprovedBookingView.as_view()),
    path("booking/change-venue/<int:pk>/", ChangeBookingVenueView.as_view()),
    # Approvals
    path("booking-approval/approve/<int:pk>/", ApproveBookingView.as_view()),
    path("booking-approval/reject/<int:pk>/", RejectBookingView.as_view()),
    path("booking-approval/request-equipment-revision/<int:pk>/", RequestEquipmentRevisionView.as_view()),
    path("booking-approval/pending/", PendingApprovalsView.as_view()),
    path("booking-approval/history/", ApprovalHistoryView.as_view()),
    path("booking-approval/approved-by-me/", ApprovedByMeBookingsView.as_view()),
    # Analytics
    path("analytics/", AnalyticsView.as_view()),
]
