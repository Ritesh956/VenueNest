from django.contrib import admin
from .models import Notification, ImportantDashboardMessage


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "title", "is_read", "created_at")
    list_filter = ("is_read",)
    ordering = ("-created_at",)
    search_fields = ("user__username", "title")


@admin.register(ImportantDashboardMessage)
class ImportantDashboardMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "priority", "is_active", "created_by", "created_at")
    list_filter = ("priority", "is_active")
    ordering = ("-priority", "-created_at")
    search_fields = ("title", "message", "created_by__username")
