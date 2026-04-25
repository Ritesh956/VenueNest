from django.contrib import admin
from .models import Proposal


@admin.register(Proposal)
class ProposalAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "user", "requested_date", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("name", "user__username")
