from django.urls import path
from .views import (
    CsrfView,
    LoginView,
    LogoutView,
    MeView,
    RegisterView,
    UpdateProfileView,
    ChangePasswordView,
    UserListCreateView,
    UserDetailView,
    RoleListCreateView,
    RoleDetailView,
    PermissionListCreateView,
    MapRoleToUserView,
    RolePermissionView,
    FacultyAdvisorListView,
    BulkUploadUsersView,
    CsvTemplateView,
)

urlpatterns = [
    # CSRF
    path("csrf/", CsrfView.as_view()),
    # Auth
    path("login/", LoginView.as_view()),
    path("logout/", LogoutView.as_view()),
    path("me/", MeView.as_view()),
    path("register/", RegisterView.as_view()),
    path("profile/", UpdateProfileView.as_view()),
    path("change-password/", ChangePasswordView.as_view()),
    # User CRUD
    path("user/", UserListCreateView.as_view()),
    path("user/<int:pk>/", UserDetailView.as_view()),
    # Role CRUD
    path("role/", RoleListCreateView.as_view()),
    path("role/<int:pk>/", RoleDetailView.as_view()),
    # Permission CRUD
    path("permission/", PermissionListCreateView.as_view()),
    # Mappings
    path("map_role_to_user/", MapRoleToUserView.as_view()),
    path("role_permission/", RolePermissionView.as_view()),
    # Helpers
    path("users/faculty-advisors/", FacultyAdvisorListView.as_view()),
    path("users/bulk-upload/", BulkUploadUsersView.as_view()),
    path("users/csv-template/", CsvTemplateView.as_view()),
]
