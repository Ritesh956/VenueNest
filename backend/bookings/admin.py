from django.contrib import admin
from .models import VenueBooking, BookingApproval


@admin.register(VenueBooking)
class VenueBookingAdmin(admin.ModelAdmin):
    list_display = (
        "id", "purpose", "requester", "requester_type", "venue",
        "event_type", "status", "approval_stage", "date", "created_at",
    )
    list_filter = ("status", "event_type", "requester_type")
    search_fields = ("purpose", "requester__username", "venue__name")
    ordering = ("-created_at",)


@admin.register(BookingApproval)
class BookingApprovalAdmin(admin.ModelAdmin):
    list_display = ("id", "booking", "approver", "stage", "status", "approval_date")
    list_filter = ("status", "stage")
    ordering = ("-approval_date",)
