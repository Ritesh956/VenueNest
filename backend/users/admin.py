from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import (
    User, Role, Permission,
    ClubMemberProfile, FacultyAdvisorProfile, StudentCouncilProfile,
    StudentWelfareProfile, AdministrationProfile, SecurityHeadProfile, NCCProfile, PlacementProfile,
)


@admin.register(Permission)
class PermissionAdmin(admin.ModelAdmin):
    list_display = ("name", "subject", "action", "description")
    search_fields = ("name", "subject", "action")
    ordering = ("subject", "action")


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ("name", "description")
    filter_horizontal = ("permissions",)
    search_fields = ("name",)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("id", "username", "name", "email", "role", "is_active", "is_staff")
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("username", "email", "name")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("VenueNest", {"fields": ("name", "registration_id", "profile_image", "role")}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("VenueNest", {"fields": ("name", "registration_id", "profile_image", "role")}),
    )


admin.site.register(ClubMemberProfile)
admin.site.register(FacultyAdvisorProfile)
admin.site.register(StudentCouncilProfile)
admin.site.register(StudentWelfareProfile)
admin.site.register(AdministrationProfile)
admin.site.register(SecurityHeadProfile)
admin.site.register(NCCProfile)
admin.site.register(PlacementProfile)
