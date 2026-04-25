import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tests_common import SWVistaTestCase, make_role, make_user, make_permission
from users.models import User, Role, Permission
from users.constants import Roles


class CsrfTests(SWVistaTestCase):
    def test_csrf_returns_token(self):
        res = self.client.get("/api/v1/auth/csrf/")
        self.assertEqual(res.status_code, 200)
        self.assertIn("csrfToken", res.json())


class LoginTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("alice", Roles.CLUB_MEMBER, password="hunter2!")

    def test_valid_login_returns_user(self):
        res = self.api_post("/api/v1/auth/login/", {"username": "alice", "password": "hunter2!"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["username"], "alice")
        self.assertIn("role", data)

    def test_invalid_password(self):
        res = self.api_post("/api/v1/auth/login/", {"username": "alice", "password": "wrong"})
        self.assertEqual(res.status_code, 401)

    def test_unknown_user(self):
        res = self.api_post("/api/v1/auth/login/", {"username": "ghost", "password": "x"})
        self.assertEqual(res.status_code, 401)

    def test_inactive_user_blocked(self):
        # Django's ModelBackend.authenticate() returns None for inactive users,
        # so this takes the same path as invalid credentials (401).
        self.user.is_active = False
        self.user.save()
        res = self.api_post("/api/v1/auth/login/", {"username": "alice", "password": "hunter2!"})
        self.assertIn(res.status_code, [401, 403])

    def test_missing_fields(self):
        res = self.api_post("/api/v1/auth/login/", {"username": "alice"})
        self.assertEqual(res.status_code, 400)


class LogoutTests(SWVistaTestCase):
    def test_logout_clears_session(self):
        user = make_user("bob", Roles.SECURITY_HEAD)
        self.login_as(user)
        # Confirm we're logged in
        self.assertEqual(self.client.session.get("user_id"), user.pk)
        res = self.api_post("/api/v1/auth/logout/")
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(self.client.session.get("user_id"))


class MeTests(SWVistaTestCase):
    def test_unauthenticated_returns_401(self):
        res = self.api_get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, 401)

    def test_authenticated_returns_user_data(self):
        user = make_user("carol", Roles.STUDENT_WELFARE)
        self.login_as(user)
        res = self.api_get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["username"], "carol")
        self.assertIsNotNone(data["role"])

    def test_authenticated_returns_profile_image_url_when_present(self):
        user = make_user("carol_image", Roles.STUDENT_WELFARE)
        user.profile_image = "users/profile-pictures/avatar.png"
        user.save(update_fields=["profile_image"])
        self.login_as(user)
        res = self.api_get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, 200)
        self.assertIn("users/profile-pictures/avatar.png", res.json()["profile_image"])


class RegisterTests(SWVistaTestCase):
    def setUp(self):
        # Roles must exist before registering
        make_role(Roles.CLUB_MEMBER)
        make_role(Roles.FACULTY_ADVISOR)
        make_role(Roles.NCC)

    def test_register_club_member(self):
        res = self.api_post("/api/v1/auth/register/", {
            "username": "newmember",
            "password": "Secret@123",
            "name": "New Member",
            "email": "nm@mit.edu",
            "role": "club_member",
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(User.objects.filter(username="newmember").exists())

    def test_register_duplicate_username(self):
        make_user("taken", Roles.NCC)
        res = self.api_post("/api/v1/auth/register/", {
            "username": "taken",
            "password": "Secret@123",
            "role": "ncc",
        })
        self.assertEqual(res.status_code, 400)

    def test_register_unknown_role(self):
        res = self.api_post("/api/v1/auth/register/", {
            "username": "newuser2",
            "password": "Secret@123",
            "role": "overlord",
        })
        self.assertEqual(res.status_code, 400)

    def test_register_creates_profile(self):
        from users.models import FacultyAdvisorProfile
        res = self.api_post("/api/v1/auth/register/", {
            "username": "fadvisor",
            "password": "Secret@123",
            "name": "Prof Smith",
            "email": "fa@mit.edu",
            "role": "faculty_advisor",
            "designation": "Associate Professor",
            "department": "Physics",
        })
        self.assertEqual(res.status_code, 201)
        user = User.objects.get(username="fadvisor")
        self.assertTrue(hasattr(user, "faculty_advisor_profile"))


class ChangePasswordTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("dave", Roles.STUDENT_COUNCIL, password="OldPass@1")
        self.login_as(self.user)

    def test_change_password_success(self):
        res = self.api_post("/api/v1/auth/change-password/", {
            "current_password": "OldPass@1",
            "new_password": "NewPass@2",
        })
        self.assertEqual(res.status_code, 200)
        # Session should be flushed — now unauthenticated
        self.assertIsNone(self.client.session.get("user_id"))

    def test_wrong_current_password(self):
        res = self.api_post("/api/v1/auth/change-password/", {
            "current_password": "Wrong!",
            "new_password": "NewPass@2",
        })
        self.assertEqual(res.status_code, 400)

    def test_unauthenticated_blocked(self):
        self.logout()
        res = self.api_post("/api/v1/auth/change-password/", {
            "current_password": "OldPass@1",
            "new_password": "NewPass@2",
        })
        self.assertEqual(res.status_code, 401)


class UpdateProfileTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("profile_user", Roles.CLUB_MEMBER)
        self.login_as(self.user)

    def test_update_profile_returns_profile_image_field(self):
        self.user.profile_image = "users/profile-pictures/me.png"
        self.user.save(update_fields=["profile_image"])
        res = self.api_put("/api/v1/auth/profile/", {"name": "Updated User"})
        self.assertEqual(res.status_code, 200)
        self.assertIn("users/profile-pictures/me.png", res.json()["profile_image"])


class UserCRUDTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("admin_user", Roles.ADMIN)
        self.login_as(self.admin)

    def test_list_users_authenticated(self):
        res = self.api_get("/api/v1/auth/user/")
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)

    def test_list_users_unauthenticated(self):
        self.logout()
        res = self.api_get("/api/v1/auth/user/")
        self.assertEqual(res.status_code, 401)

    def test_get_user_detail(self):
        target = make_user("target_user", Roles.NCC)
        res = self.api_get(f"/api/v1/auth/user/{target.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["username"], "target_user")

    def test_get_nonexistent_user(self):
        res = self.api_get("/api/v1/auth/user/99999/")
        self.assertEqual(res.status_code, 404)

    def test_delete_user(self):
        target = make_user("delete_me", Roles.PLACEMENT)
        res = self.api_delete(f"/api/v1/auth/user/{target.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(User.objects.filter(pk=target.pk).exists())

    def test_create_user(self):
        role = make_role(Roles.NCC)
        res = self.api_post("/api/v1/auth/user/", {
            "username": "newncc",
            "name": "New NCC User",
            "email": "newncc@mit.edu",
            "password": "Pass@123",
            "role_id": role.pk,
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(User.objects.filter(username="newncc").exists())

    def test_create_user_duplicate_username(self):
        make_user("existing_user", Roles.NCC)
        role = make_role(Roles.PLACEMENT)
        res = self.api_post("/api/v1/auth/user/", {
            "username": "existing_user",
            "name": "Dup User",
            "email": "dup@mit.edu",
            "password": "Pass@123",
            "role_id": role.pk,
        })
        self.assertEqual(res.status_code, 400)

    def test_create_user_allows_blank_registration_id_for_multiple_users(self):
        role = make_role(Roles.NCC)
        res1 = self.api_post("/api/v1/auth/user/", {
            "username": "blankreg1",
            "name": "Blank Reg One",
            "email": "blankreg1@mit.edu",
            "password": "Pass@123",
            "role_id": role.pk,
            "registration_id": "",
        })
        res2 = self.api_post("/api/v1/auth/user/", {
            "username": "blankreg2",
            "name": "Blank Reg Two",
            "email": "blankreg2@mit.edu",
            "password": "Pass@123",
            "role_id": role.pk,
            "registration_id": "",
        })

        self.assertEqual(res1.status_code, 201)
        self.assertEqual(res2.status_code, 201)

    def test_create_user_duplicate_registration_id_returns_clear_message(self):
        role = make_role(Roles.NCC)
        self.api_post("/api/v1/auth/user/", {
            "username": "regdup1",
            "name": "Reg Dup One",
            "email": "regdup1@mit.edu",
            "password": "Pass@123",
            "role_id": role.pk,
            "registration_id": "RID-001",
        })

        res = self.api_post("/api/v1/auth/user/", {
            "username": "regdup2",
            "name": "Reg Dup Two",
            "email": "regdup2@mit.edu",
            "password": "Pass@123",
            "role_id": role.pk,
            "registration_id": "RID-001",
        })

        self.assertEqual(res.status_code, 400)
        self.assertIn("Registration ID already exists", res.json().get("error", ""))

    def test_update_user(self):
        target = make_user("updatable", Roles.NCC)
        res = self.api_put(f"/api/v1/auth/user/{target.pk}/", {"name": "Updated Name"})
        self.assertEqual(res.status_code, 200)
        target.refresh_from_db()
        self.assertEqual(target.name, "Updated Name")

    def test_update_nonexistent_user(self):
        res = self.api_put("/api/v1/auth/user/99999/", {"name": "Ghost"})
        self.assertEqual(res.status_code, 404)


class RoleCRUDTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("admin2", Roles.ADMIN)
        self.login_as(self.admin)

    def test_list_roles(self):
        res = self.api_get("/api/v1/auth/role/")
        self.assertEqual(res.status_code, 200)
        self.assertIsInstance(res.json(), list)

    def test_create_role(self):
        res = self.api_post("/api/v1/auth/role/", {"name": "TestRole", "description": "A test role"})
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Role.objects.filter(name="TestRole").exists())

    def test_delete_role(self):
        role = make_role("TempRole")
        res = self.api_delete(f"/api/v1/auth/role/{role.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Role.objects.filter(name="TempRole").exists())


class PermissionTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("admin3", Roles.ADMIN)
        self.login_as(self.admin)

    def test_list_permissions(self):
        res = self.api_get("/api/v1/auth/permission/")
        self.assertEqual(res.status_code, 200)

    def test_create_permission(self):
        res = self.api_post("/api/v1/auth/permission/", {
            "subject": "report",
            "action": "export",
            "name": "report.export",
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Permission.objects.filter(name="report.export").exists())


class MapRolePermissionTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("admin4", Roles.ADMIN)
        self.login_as(self.admin)
        self.role = make_role("SomeRole")
        self.perm = make_permission("booking", "read")

    def test_add_permission_to_role(self):
        res = self.api_post("/api/v1/auth/role_permission/", {
            "role_id": self.role.pk,
            "permission_id": self.perm.pk,
            "action": "add",
        })
        self.assertEqual(res.status_code, 200)
        self.assertIn(self.perm, self.role.permissions.all())

    def test_remove_permission_from_role(self):
        self.role.permissions.add(self.perm)
        res = self.api_post("/api/v1/auth/role_permission/", {
            "role_id": self.role.pk,
            "permission_id": self.perm.pk,
            "action": "remove",
        })
        self.assertEqual(res.status_code, 200)
        self.assertNotIn(self.perm, self.role.permissions.all())

    def test_map_role_to_user(self):
        user = make_user("reassign_user", Roles.NCC)
        new_role = make_role("NewRole2")
        res = self.api_post("/api/v1/auth/map_role_to_user/", {
            "user_id": user.pk,
            "role_id": new_role.pk,
        })
        self.assertEqual(res.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.role, new_role)


class FacultyAdvisorListTests(SWVistaTestCase):
    def test_list_faculty_advisors(self):
        from tests_common import make_faculty_advisor
        u = make_user("who", Roles.CLUB_MEMBER)
        self.login_as(u)
        make_faculty_advisor("fa_one")
        make_faculty_advisor("fa_two")
        res = self.api_get("/api/v1/auth/users/faculty-advisors/")
        self.assertEqual(res.status_code, 200)
        usernames = [item["username"] for item in res.json()]
        self.assertIn("fa_one", usernames)
        self.assertIn("fa_two", usernames)


class BulkUploadUsersTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("bulk_admin", Roles.ADMIN)
        self.login_as(self.admin)
        # Roles must exist before bulk upload resolves them
        make_role(Roles.CLUB_MEMBER)
        make_role(Roles.NCC)

    def _upload(self, csv_text):
        from django.core.files.uploadedfile import SimpleUploadedFile
        f = SimpleUploadedFile("users.csv", csv_text.encode(), content_type="text/csv")
        return self.client.post("/api/v1/auth/users/bulk-upload/", {"file": f})

    def test_bulk_upload_creates_users(self):
        csv_text = "username,name,email,password,role\nbulk_u1,Bulk One,bu1@mit.edu,Pass@123,club_member\nbulk_u2,Bulk Two,bu2@mit.edu,Pass@123,ncc"
        res = self._upload(csv_text)
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        successes = [r for r in results if r["status"] == "success"]
        self.assertEqual(len(successes), 2)
        self.assertTrue(User.objects.filter(username="bulk_u1").exists())
        self.assertTrue(User.objects.filter(username="bulk_u2").exists())

    def test_bulk_upload_missing_columns(self):
        res = self._upload("username,name\nfoo,Bar")
        self.assertEqual(res.status_code, 400)
        self.assertIn("missing", res.json()["error"].lower())

    def test_bulk_upload_duplicate_username_returns_error_row(self):
        make_user("dup_bulk", Roles.NCC)
        csv_text = "username,name,email,password,role\ndup_bulk,Dup User,dup@mit.edu,Pass@123,club_member"
        res = self._upload(csv_text)
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(results[0]["status"], "error")

    def test_bulk_upload_unknown_role_returns_error_row(self):
        csv_text = "username,name,email,password,role\nunknown_role_user,Test,t@mit.edu,Pass@123,overlord"
        res = self._upload(csv_text)
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(results[0]["status"], "error")

    def test_bulk_upload_unauthenticated(self):
        self.logout()
        res = self._upload("username,name,email,password,role\nuser9,User9,u9@mit.edu,Pass@123,club_member")
        self.assertEqual(res.status_code, 401)

    def test_bulk_upload_no_file(self):
        res = self.client.post("/api/v1/auth/users/bulk-upload/", {})
        self.assertEqual(res.status_code, 400)

    def test_csv_template_returns_csv(self):
        res = self.client.get("/api/v1/auth/users/csv-template/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "text/csv")
        content = res.content.decode()
        for col in ("username", "name", "email", "password", "role"):
            self.assertIn(col, content)
