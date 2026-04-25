import csv
import io
import logging

from django.contrib.auth import authenticate
from django.http import JsonResponse, HttpResponse
from django.middleware.csrf import get_token
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.db import IntegrityError
from botocore.exceptions import BotoCoreError, ClientError

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .models import User, Role, Permission
from .serializers import (
    LoginSerializer,
    RegisterSerializer,
    UserSerializer,
    UserCreateSerializer,
    UpdateProfileSerializer,
    ChangePasswordSerializer,
    RoleSerializer,
    PermissionSerializer,
    RoleMinimalSerializer,
)
from .constants import Roles
from .decorators import login_required, require_permission


logger = logging.getLogger("swvista")


# ── Helper to build the session payload ──────────────────────────────────────

def _build_session_data(user):
    return {
        "user_id": user.pk,
        "username": user.username,
        "role": user.role_name,
        "permissions": user.get_permissions_list(),
    }


def _file_url(request, field_file):
    if not field_file:
        return None
    url = field_file.url
    if request and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url


def _ensure_system_roles():
    existing = set(Role.objects.filter(name__in=Roles.ALL).values_list("name", flat=True))
    missing = [Role(name=role_name) for role_name in Roles.ALL if role_name not in existing]
    if missing:
        Role.objects.bulk_create(missing, ignore_conflicts=True)


def _user_response_data(user, request=None):
    # Handle both old format (name field) and new format (first_name/last_name)
    first_name = user.first_name
    last_name = user.last_name
    
    # If first_name and last_name are empty, try to use the name field
    if not first_name and not last_name and user.name:
        # Split name into first and last
        name_parts = user.name.split(" ", 1)
        first_name = name_parts[0] if len(name_parts) > 0 else ""
        last_name = name_parts[1] if len(name_parts) > 1 else ""
    
    return {
        "id": user.pk,
        "username": user.username,
        "first_name": first_name,
        "last_name": last_name,
        "email": user.email,
        "registration_id": user.registration_id,
        "profile_image": _file_url(request, user.profile_image),
        "role": {"id": user.role.pk, "name": user.role.name} if user.role else None,
        "permissions": user.get_permissions_list(),
        "is_active": user.is_active,
    }


# ── CSRF ─────────────────────────────────────────────────────────────────────

class CsrfView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        token = get_token(request)
        return Response({"csrfToken": token})


# ── Auth views ────────────────────────────────────────────────────────────────

class LoginView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        username = serializer.validated_data["username"]
        password = serializer.validated_data["password"]

        user = authenticate(request, username=username, password=password)
        if not user:
            return Response({"error": "Invalid credentials."}, status=401)
        if not user.is_active:
            return Response({"error": "Account is disabled."}, status=403)

        session_data = _build_session_data(user)
        for key, value in session_data.items():
            request.session[key] = value

        return Response(_user_response_data(user, request))


class LogoutView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        request.session.flush()
        return Response({"message": "Logged out."})


class MeView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        user_id = request.session.get("user_id")
        if not user_id:
            return Response({"error": "Not authenticated."}, status=401)
        try:
            user = User.objects.select_related("role").get(pk=user_id)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)
        return Response(_user_response_data(user, request))


class RegisterView(APIView):
    authentication_classes = []
    permission_classes = []

    # Maps frontend role strings to backend Role names
    ROLE_MAP = {
        "club_member": Roles.CLUB_MEMBER,
        "clubmember": Roles.CLUB_MEMBER,
        "ncc": Roles.NCC,
        "placement": Roles.PLACEMENT,
        "faculty_advisor": Roles.FACULTY_ADVISOR,
        "facultyadvisor": Roles.FACULTY_ADVISOR,
        "student_council": Roles.STUDENT_COUNCIL,
        "studentcouncil": Roles.STUDENT_COUNCIL,
        "student_welfare": Roles.STUDENT_WELFARE,
        "studentwelfare": Roles.STUDENT_WELFARE,
        "administration": Roles.ADMINISTRATION,
        "security_head": Roles.SECURITY_HEAD,
        "securityhead": Roles.SECURITY_HEAD,
        "admin": Roles.ADMIN,
    }

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        data = serializer.validated_data
        role_str = data["role"].lower().replace(" ", "_")
        role_name = self.ROLE_MAP.get(role_str)
        if not role_name:
            return Response({"error": f"Unknown role: {data['role']}"}, status=400)

        try:
            role = Role.objects.get(name=role_name)
        except Role.DoesNotExist:
            return Response({"error": f"Role '{role_name}' not found in database."}, status=400)

        if User.objects.filter(username=data["username"]).exists():
            return Response({"error": "Username already taken."}, status=400)

        # Split name into first_name and last_name
        name_parts = data.get("name", "").split(" ", 1)
        first_name = name_parts[0] if len(name_parts) > 0 else ""
        last_name = name_parts[1] if len(name_parts) > 1 else ""

        user = User.objects.create_user(
            username=data["username"],
            password=data["password"],
            first_name=first_name,
            last_name=last_name,
            email=data.get("email", ""),
            registration_id=data.get("registration_id") or None,
            role=role,
        )

        self._create_profile(user, role_name, data)
        return Response(_user_response_data(user, request), status=201)

    def _create_profile(self, user, role_name, data):
        from .models import (
            ClubMemberProfile, FacultyAdvisorProfile, StudentCouncilProfile,
            StudentWelfareProfile, AdministrationProfile, SecurityHeadProfile, NCCProfile, PlacementProfile,
        )

        if role_name == Roles.CLUB_MEMBER:
            club = None
            if data.get("club_name"):
                from clubs.models import Club
                club = Club.objects.filter(name=data["club_name"]).first()
            ClubMemberProfile.objects.create(
                user=user,
                learner_id=data.get("learner_id", ""),
                reg_number=data.get("reg_number", ""),
                post=data.get("post", ""),
                club=club,
            )
            if club:
                from clubs.models import ClubMember
                ClubMember.objects.get_or_create(club=club, user=user)

        elif role_name == Roles.FACULTY_ADVISOR:
            FacultyAdvisorProfile.objects.create(
                user=user,
                designation=data.get("designation", ""),
                department=data.get("department", ""),
                emp_id=data.get("emp_id", ""),
            )
        elif role_name == Roles.STUDENT_COUNCIL:
            StudentCouncilProfile.objects.create(user=user, designation=data.get("designation", ""))
        elif role_name == Roles.STUDENT_WELFARE:
            StudentWelfareProfile.objects.create(
                user=user,
                designation=data.get("designation", ""),
                emp_id=data.get("emp_id", ""),
            )
        elif role_name == Roles.ADMINISTRATION:
            AdministrationProfile.objects.create(user=user, designation=data.get("designation", ""))
        elif role_name == Roles.SECURITY_HEAD:
            SecurityHeadProfile.objects.create(user=user, designation=data.get("designation", ""))
        elif role_name == Roles.NCC:
            NCCProfile.objects.create(user=user, designation=data.get("designation", ""))
        elif role_name == Roles.PLACEMENT:
            PlacementProfile.objects.create(user=user, designation=data.get("designation", ""))


class UpdateProfileView(APIView):
    authentication_classes = []
    permission_classes = []
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def put(self, request):
        user_id = request.session.get("user_id")
        if not user_id:
            return Response({"error": "Not authenticated."}, status=401)
        try:
            user = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        payload = request.data.copy()
        remove_profile_image = str(payload.pop("remove_profile_image", "")).lower() in {"1", "true", "yes"}
        old_profile_image_name = user.profile_image.name if user.profile_image else None

        has_profile_fields = any(
            key in payload for key in ("name", "email", "registration_id", "profile_image")
        )
        has_profile_image_file = "profile_image" in request.FILES
        if not has_profile_fields and not has_profile_image_file and not remove_profile_image:
            return Response(
                {"error": "No profile updates were provided."},
                status=400,
            )

        serializer = UpdateProfileSerializer(user, data=payload, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        try:
            serializer.save()

            if remove_profile_image and user.profile_image:
                user.profile_image.delete(save=False)
                user.profile_image = None
                user.save(update_fields=["profile_image"])

            new_profile_image_name = user.profile_image.name if user.profile_image else None
            if old_profile_image_name and old_profile_image_name != new_profile_image_name and not remove_profile_image:
                user.profile_image.storage.delete(old_profile_image_name)
        except (BotoCoreError, ClientError) as exc:
            logger.exception("Profile image storage operation failed for user_id=%s", user.pk)
            return Response(
                {
                    "error": "Profile image upload failed. Please verify S3 credentials, bucket access, region, and prefix.",
                    "details": str(exc),
                },
                status=502,
            )
        except Exception as exc:
            logger.exception("Unexpected profile update failure for user_id=%s", user.pk)
            return Response({"error": "Profile update failed.", "details": str(exc)}, status=500)

        return Response(_user_response_data(user, request))


class ChangePasswordView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        user_id = request.session.get("user_id")
        if not user_id:
            return Response({"error": "Not authenticated."}, status=401)
        try:
            user = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        serializer = ChangePasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        if not user.check_password(serializer.validated_data["current_password"]):
            return Response({"error": "Current password is incorrect."}, status=400)

        user.set_password(serializer.validated_data["new_password"])
        user.save()
        request.session.flush()
        return Response({"message": "Password changed. Please log in again."})


# ── User CRUD (Admin) ─────────────────────────────────────────────────────────

class UserListCreateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        users = User.objects.select_related("role").all()
        return Response(UserSerializer(users, many=True).data)

        _ensure_system_roles()
    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        serializer = UserCreateSerializer(data=request.data)
        if not serializer.is_valid():
            errors = serializer.errors
            reg_errors = errors.get("registration_id")
            username_errors = errors.get("username")
            if reg_errors:
                return Response(
                    {
                        "error": "Registration ID already exists. Use a unique value or leave it blank.",
                        "details": errors,
                    },
                    status=400,
                )
            if username_errors:
                return Response({"error": "Username already exists.", "details": errors}, status=400)
            return Response(serializer.errors, status=400)
        try:
            user = serializer.save()
        except IntegrityError as exc:
            message = str(exc).lower()
            if "registration_id" in message:
                return Response(
                    {"error": "Registration ID already exists. Use a unique value or leave it blank."},
                    status=400,
                )
            if "username" in message:
                return Response({"error": "Username already exists."}, status=400)
            return Response({"error": "Could not save user due to a duplicate value."}, status=400)
        return Response(UserSerializer(user).data, status=201)


class UserDetailView(APIView):
    authentication_classes = []
    permission_classes = []

    def _get_user(self, pk):
        try:
            return User.objects.select_related("role").get(pk=pk)
        except User.DoesNotExist:
            return None

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        user = self._get_user(pk)
        if not user:
            return Response({"error": "User not found."}, status=404)
        return Response(UserSerializer(user).data)

    def put(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        user = self._get_user(pk)
        if not user:
            return Response({"error": "User not found."}, status=404)
        serializer = UserSerializer(user, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        user = self._get_user(pk)
        if not user:
            return Response({"error": "User not found."}, status=404)
        user.delete()
        return Response(status=204)


# ── Role CRUD ─────────────────────────────────────────────────────────────────

class RoleListCreateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        _ensure_system_roles()
        roles = Role.objects.prefetch_related("permissions").all()
        return Response(RoleSerializer(roles, many=True).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        serializer = RoleSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        role = serializer.save()
        return Response(RoleSerializer(role).data, status=201)


class RoleDetailView(APIView):
    authentication_classes = []
    permission_classes = []

    def _get_role(self, pk):
        try:
            return Role.objects.prefetch_related("permissions").get(pk=pk)
        except Role.DoesNotExist:
            return None

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        role = self._get_role(pk)
        if not role:
            return Response({"error": "Role not found."}, status=404)
        return Response(RoleSerializer(role).data)

    def put(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        role = self._get_role(pk)
        if not role:
            return Response({"error": "Role not found."}, status=404)
        serializer = RoleSerializer(role, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        serializer.save()
        return Response(RoleSerializer(role).data)

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        role = self._get_role(pk)
        if not role:
            return Response({"error": "Role not found."}, status=404)
        role.delete()
        return Response(status=204)


# ── Permission CRUD ───────────────────────────────────────────────────────────

class PermissionListCreateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        perms = Permission.objects.all()
        return Response(PermissionSerializer(perms, many=True).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        serializer = PermissionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        perm = serializer.save()
        return Response(PermissionSerializer(perm).data, status=201)


# ── Role ↔ User / Role ↔ Permission mapping ────────────────────────────────

class MapRoleToUserView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        user_id = request.data.get("user_id")
        role_id = request.data.get("role_id")
        if not user_id or not role_id:
            return Response({"error": "user_id and role_id are required."}, status=400)
        try:
            user = User.objects.get(pk=user_id)
            role = Role.objects.get(pk=role_id)
        except (User.DoesNotExist, Role.DoesNotExist):
            return Response({"error": "User or Role not found."}, status=404)
        user.role = role
        user.save()
        return Response(UserSerializer(user).data)


class RolePermissionView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        role_id = request.data.get("role_id")
        permission_id = request.data.get("permission_id")
        action = request.data.get("action", "add")  # "add" or "remove"
        if not role_id or not permission_id:
            return Response({"error": "role_id and permission_id are required."}, status=400)
        try:
            role = Role.objects.get(pk=role_id)
            perm = Permission.objects.get(pk=permission_id)
        except (Role.DoesNotExist, Permission.DoesNotExist):
            return Response({"error": "Role or Permission not found."}, status=404)
        if action == "remove":
            role.permissions.remove(perm)
        else:
            role.permissions.add(perm)
        return Response(RoleSerializer(role).data)


# ── Faculty advisors list ─────────────────────────────────────────────────────

class FacultyAdvisorListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        advisors = User.objects.filter(role__name=Roles.FACULTY_ADVISOR).select_related("role")
        return Response(UserSerializer(advisors, many=True).data)


# ── Bulk upload users ─────────────────────────────────────────────────────────

class BulkUploadUsersView(APIView):
    authentication_classes = []
    permission_classes = []

    REQUIRED_COLUMNS = {"username", "name", "email", "password", "role"}

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        csv_file = request.FILES.get("file")
        if not csv_file:
            return Response({"error": "No file provided."}, status=400)

        try:
            content = csv_file.read().decode("utf-8")
        except Exception:
            return Response({"error": "Could not decode file. Use UTF-8 encoding."}, status=400)

        reader = csv.DictReader(io.StringIO(content))
        if not self.REQUIRED_COLUMNS.issubset(set(reader.fieldnames or [])):
            missing = self.REQUIRED_COLUMNS - set(reader.fieldnames or [])
            return Response({"error": f"Missing columns: {', '.join(missing)}"}, status=400)

        results = []
        register_view = RegisterView()

        for i, row in enumerate(reader, start=2):
            row_data = {k: (v or "").strip() for k, v in row.items()}
            fake_request = _FakeRequest(row_data)
            serializer = RegisterSerializer(data=row_data)
            if not serializer.is_valid():
                results.append({"row": i, "status": "error", "errors": serializer.errors})
                continue
            try:
                data = serializer.validated_data
                role_str = data["role"].lower().replace(" ", "_")
                role_name = RegisterView.ROLE_MAP.get(role_str)
                if not role_name:
                    results.append({"row": i, "status": "error", "errors": {"role": f"Unknown role: {data['role']}"}})
                    continue
                role = Role.objects.get(name=role_name)
                if User.objects.filter(username=data["username"]).exists():
                    results.append({"row": i, "status": "error", "errors": {"username": "Already exists"}})
                    continue
                user = User.objects.create_user(
                    username=data["username"],
                    password=data["password"],
                    name=data.get("name", ""),
                    email=data.get("email", ""),
                    registration_id=data.get("registration_id") or None,
                    role=role,
                )
                register_view._create_profile(user, role_name, data)
                results.append({"row": i, "status": "success", "username": user.username})
            except Exception as e:
                results.append({"row": i, "status": "error", "errors": str(e)})

        return Response({"results": results})


class CsvTemplateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="users_template.csv"'
        writer = csv.writer(response)
        writer.writerow([
            "username", "name", "email", "password", "role",
            "registration_id", "club_name", "learner_id", "reg_number",
            "post", "designation", "department", "emp_id",
        ])
        writer.writerow([
            "jdoe", "John Doe", "jdoe@mit.edu", "Pass@123", "ClubMember",
            "210101001", "TechClub", "L123", "R456", "Member", "", "", "",
        ])
        return response


class _FakeRequest:
    """Minimal request-like object for reusing RegisterView logic in bulk upload."""
    def __init__(self, data):
        self.data = data
