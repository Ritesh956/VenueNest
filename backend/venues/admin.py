from django.contrib import admin
from .models import Venue, BlockedPeriod, VenueBlockedPeriod


@admin.register(Venue)
class VenueAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "capacity", "is_outdoor", "allow_multiple_bookings")
    list_filter = ("is_outdoor", "allow_multiple_bookings")
    search_fields = ("name", "address")


@admin.register(BlockedPeriod)
class BlockedPeriodAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "start_date", "end_date")
    ordering = ("-start_date",)


@admin.register(VenueBlockedPeriod)
class VenueBlockedPeriodAdmin(admin.ModelAdmin):
    list_display = ("id", "venue", "name", "start_date", "end_date")
    list_filter = ("venue",)
    search_fields = ("venue__name", "name")
    ordering = ("-start_date",)
