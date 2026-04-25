from django.contrib import admin
from .models import Club, ClubMember

# hello
@admin.register(Club)
class ClubAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "is_banned", "created_at")
    search_fields = ("name",)
    list_filter = ("is_banned",)


@admin.register(ClubMember)
class ClubMemberAdmin(admin.ModelAdmin):
    list_display = ("id", "club", "user")
    search_fields = ("club__name", "user__username")
