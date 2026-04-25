import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tests_common import SWVistaTestCase, make_user, make_club, make_club_member, make_faculty_advisor
from users.constants import Roles
from users.models import ClubMemberProfile
from clubs.models import Club, ClubMember


class PublicClubListTests(SWVistaTestCase):
    """Public endpoint — no auth required."""

    def test_public_list_no_auth(self):
        make_club("Coding Club")
        res = self.api_get("/api/v1/clubs/public/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(any(c["name"] == "Coding Club" for c in res.json()))

    def test_public_list_excludes_banned_clubs(self):
        make_club("Open Club")
        make_club("Banned Club", banned=True)
        res = self.api_get("/api/v1/clubs/public/")
        names = [c["name"] for c in res.json()]
        self.assertIn("Open Club", names)
        self.assertNotIn("Banned Club", names)


class ClubCRUDTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("club_admin", Roles.ADMIN)
        self.login_as(self.user)

    def test_list_clubs_authenticated(self):
        make_club("Science Club")
        res = self.api_get("/api/v1/clubs/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(any(c["name"] == "Science Club" for c in res.json()))

    def test_list_clubs_unauthenticated(self):
        self.logout()
        res = self.api_get("/api/v1/clubs/")
        self.assertEqual(res.status_code, 401)

    def test_create_club(self):
        res = self.api_post("/api/v1/clubs/", {"name": "Drama Club", "description": "All about drama"})
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Club.objects.filter(name="Drama Club").exists())

    def test_create_club_duplicate_name(self):
        make_club("Unique Club")
        res = self.api_post("/api/v1/clubs/", {"name": "Unique Club"})
        self.assertEqual(res.status_code, 400)

    def test_get_club_detail(self):
        club = make_club("Music Club")
        res = self.api_get(f"/api/v1/clubs/{club.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["name"], "Music Club")

    def test_get_nonexistent_club(self):
        res = self.api_get("/api/v1/clubs/99999/")
        self.assertEqual(res.status_code, 404)

    def test_update_club(self):
        club = make_club("Old Name Club")
        res = self.api_put(f"/api/v1/clubs/{club.pk}/", {"name": "Old Name Club", "description": "Updated"})
        self.assertEqual(res.status_code, 200)
        club.refresh_from_db()
        self.assertEqual(club.description, "Updated")

    def test_delete_club(self):
        club = make_club("Delete Me Club")
        res = self.api_delete(f"/api/v1/clubs/{club.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Club.objects.filter(pk=club.pk).exists())


class ClubMemberClubDetailsTests(SWVistaTestCase):
    def setUp(self):
        self.club = make_club("Member Edit Club")
        self.member = make_club_member("club_editor", club=self.club)
        self.login_as(self.member)

    def test_club_member_can_get_own_club_details(self):
        res = self.api_get("/api/v1/clubs/my/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["id"], self.club.id)

    def test_club_member_can_update_own_club_description(self):
        res = self.api_put("/api/v1/clubs/my/", {"description": "Updated by club member"})
        self.assertEqual(res.status_code, 200)
        self.club.refresh_from_db()
        self.assertEqual(self.club.description, "Updated by club member")

    def test_non_club_member_cannot_use_my_club_endpoint(self):
        admin = make_user("club_edit_admin", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_put("/api/v1/clubs/my/", {"description": "Not allowed"})
        self.assertEqual(res.status_code, 403)

    def test_club_member_without_assigned_club_gets_not_found(self):
        self.member.club_member_profile.club = None
        self.member.club_member_profile.save(update_fields=["club"])
        res = self.api_get("/api/v1/clubs/my/")
        self.assertEqual(res.status_code, 404)


class ClubMemberTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("member_admin", Roles.ADMIN)
        self.login_as(self.admin)
        self.club = make_club("Robotics Club")

    def test_add_member_to_club(self):
        new_user = make_user("robot_user", Roles.CLUB_MEMBER)
        res = self.api_post(f"/api/v1/clubs/{self.club.pk}/members/add/", {"user_id": new_user.pk})
        self.assertEqual(res.status_code, 201)
        self.assertTrue(ClubMember.objects.filter(club=self.club, user=new_user).exists())

    def test_add_duplicate_member(self):
        new_user = make_user("dup_user", Roles.CLUB_MEMBER)
        ClubMember.objects.create(club=self.club, user=new_user)
        res = self.api_post(f"/api/v1/clubs/{self.club.pk}/members/add/", {"user_id": new_user.pk})
        self.assertEqual(res.status_code, 400)
        self.assertIn("already a member", res.json()["error"])

    def test_add_member_to_second_club_rejected(self):
        """A user already in one club cannot be added to a different club."""
        other_club = make_club("Other Club")
        user = make_user("one_club_user", Roles.CLUB_MEMBER)
        ClubMember.objects.create(club=self.club, user=user)
        res = self.api_post(f"/api/v1/clubs/{other_club.pk}/members/add/", {"user_id": user.pk})
        self.assertEqual(res.status_code, 400)
        self.assertIn("already a member of", res.json()["error"])

    def test_remove_member(self):
        member_user = make_user("removable_user", Roles.CLUB_MEMBER)
        ClubMember.objects.create(club=self.club, user=member_user)
        res = self.api_delete(f"/api/v1/clubs/{self.club.pk}/members/remove/{member_user.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(ClubMember.objects.filter(club=self.club, user=member_user).exists())

    def test_remove_nonexistent_member(self):
        non_member = make_user("non_member", Roles.CLUB_MEMBER)
        res = self.api_delete(f"/api/v1/clubs/{self.club.pk}/members/remove/{non_member.pk}/")
        self.assertEqual(res.status_code, 404)

    def test_add_member_syncs_club_member_profile(self):
        """AddMemberView must update ClubMemberProfile.club so the user can book for this club."""
        new_user = make_user("profile_sync_user", Roles.CLUB_MEMBER)
        ClubMemberProfile.objects.create(user=new_user, club=None)
        self.api_post(f"/api/v1/clubs/{self.club.pk}/members/add/", {"user_id": new_user.pk})
        profile = ClubMemberProfile.objects.get(user=new_user)
        self.assertEqual(profile.club, self.club)

    def test_remove_member_clears_club_member_profile(self):
        """RemoveMemberView must clear ClubMemberProfile.club when the user is removed."""
        member_user = make_user("profile_clear_user", Roles.CLUB_MEMBER)
        ClubMemberProfile.objects.create(user=member_user, club=self.club)
        ClubMember.objects.create(club=self.club, user=member_user)
        self.api_delete(f"/api/v1/clubs/{self.club.pk}/members/remove/{member_user.pk}/")
        profile = ClubMemberProfile.objects.get(user=member_user)
        self.assertIsNone(profile.club)


class ClubBanUnbanTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("ban_admin", Roles.ADMIN)
        self.login_as(self.admin)
        self.club = make_club("Trouble Club")

    def test_ban_club(self):
        res = self.api_post(f"/api/v1/clubs/{self.club.pk}/ban/", {"reason": "Violated rules"})
        self.assertEqual(res.status_code, 200)
        self.club.refresh_from_db()
        self.assertTrue(self.club.is_banned)
        self.assertEqual(self.club.ban_reason, "Violated rules")

    def test_ban_requires_reason(self):
        res = self.api_post(f"/api/v1/clubs/{self.club.pk}/ban/", {})
        self.assertEqual(res.status_code, 400)

    def test_unban_club(self):
        self.club.is_banned = True
        self.club.ban_reason = "Old reason"
        self.club.save()
        res = self.api_post(f"/api/v1/clubs/{self.club.pk}/unban/")
        self.assertEqual(res.status_code, 200)
        self.club.refresh_from_db()
        self.assertFalse(self.club.is_banned)
        self.assertEqual(self.club.ban_reason, "")

    def test_unban_not_banned_club(self):
        # UnbanClubView is idempotent — calling it on a non-banned club returns 200.
        res = self.api_post(f"/api/v1/clubs/{self.club.pk}/unban/")
        self.assertEqual(res.status_code, 200)
        self.club.refresh_from_db()
        self.assertFalse(self.club.is_banned)

    def test_banned_club_list(self):
        banned1 = make_club("Banned One", banned=True)
        banned2 = make_club("Banned Two", banned=True)
        active = make_club("Active Club")
        res = self.api_get("/api/v1/clubs/banned/")
        self.assertEqual(res.status_code, 200)
        names = [c["name"] for c in res.json()]
        self.assertIn("Banned One", names)
        self.assertIn("Banned Two", names)
        self.assertNotIn("Active Club", names)


class ClubBulkUploadTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("bulk_admin", Roles.ADMIN)
        self.login_as(self.user)

    def _upload(self, csv_text):
        from django.core.files.uploadedfile import SimpleUploadedFile
        f = SimpleUploadedFile("clubs.csv", csv_text.encode(), content_type="text/csv")
        return self.client.post("/api/v1/clubs/bulk-upload/", {"file": f})

    def test_bulk_upload_creates_clubs(self):
        res = self._upload("name,description\nBulk Club A,First club\nBulk Club B,Second club")
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        created = [r for r in results if r["status"] == "created"]
        self.assertEqual(len(created), 2)
        self.assertTrue(Club.objects.filter(name="Bulk Club A").exists())
        self.assertTrue(Club.objects.filter(name="Bulk Club B").exists())

    def test_bulk_upload_missing_name_column(self):
        res = self._upload("description\nNo name here")
        self.assertEqual(res.status_code, 400)
        self.assertIn("name", res.json()["error"].lower())

    def test_bulk_upload_duplicate_name_returns_error_row(self):
        make_club("Existing Club")
        res = self._upload("name,description\nExisting Club,Copy")
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(results[0]["status"], "error")
        self.assertIn("already exists", results[0]["errors"])

    def test_bulk_upload_empty_name_row_returns_error(self):
        res = self._upload("name,description\n,No name")
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(results[0]["status"], "error")

    def test_bulk_upload_unauthenticated(self):
        self.logout()
        res = self._upload("name\nSome Club")
        self.assertEqual(res.status_code, 401)

    def test_bulk_upload_no_file(self):
        res = self.client.post("/api/v1/clubs/bulk-upload/", {})
        self.assertEqual(res.status_code, 400)

    def test_csv_template_returns_csv(self):
        res = self.client.get("/api/v1/clubs/csv-template/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "text/csv")
        content = res.content.decode()
        self.assertIn("name", content)
        self.assertIn("description", content)


class ClubFacultyAdvisorTests(SWVistaTestCase):
    """Tests for the many-to-many Faculty Advisor relationship on Club."""

    def setUp(self):
        self.admin = make_user("fa_admin", Roles.ADMIN)
        self.login_as(self.admin)
        self.club = make_club("FA Test Club")
        self.fa1 = make_faculty_advisor("advisor_one")
        self.fa2 = make_faculty_advisor("advisor_two")

    def test_club_detail_returns_faculty_advisors_list(self):
        """GET /clubs/<pk>/ returns faculty_advisors as a list."""
        self.club.faculty_advisors.set([self.fa1, self.fa2])
        res = self.api_get(f"/api/v1/clubs/{self.club.pk}/")
        self.assertEqual(res.status_code, 200)
        fa_ids = [fa["id"] for fa in res.json()["faculty_advisors"]]
        self.assertIn(self.fa1.pk, fa_ids)
        self.assertIn(self.fa2.pk, fa_ids)

    def test_club_detail_no_advisors_returns_empty_list(self):
        """faculty_advisors is [] when no FA is assigned."""
        res = self.api_get(f"/api/v1/clubs/{self.club.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["faculty_advisors"], [])

    def test_create_club_with_faculty_advisor_ids(self):
        """POST /clubs/ with faculty_advisor_ids sets the M2M correctly."""
        res = self.api_post("/api/v1/clubs/", {
            "name": "New FA Club",
            "faculty_advisor_ids": [self.fa1.pk, self.fa2.pk],
        })
        self.assertEqual(res.status_code, 201)
        club = Club.objects.get(name="New FA Club")
        fa_ids = list(club.faculty_advisors.values_list("id", flat=True))
        self.assertIn(self.fa1.pk, fa_ids)
        self.assertIn(self.fa2.pk, fa_ids)

    def test_update_club_replaces_faculty_advisor_ids(self):
        """PUT /clubs/<pk>/ with faculty_advisor_ids replaces existing FAs."""
        self.club.faculty_advisors.set([self.fa1])
        res = self.api_put(f"/api/v1/clubs/{self.club.pk}/", {
            "name": self.club.name,
            "faculty_advisor_ids": [self.fa2.pk],
        })
        self.assertEqual(res.status_code, 200)
        self.club.refresh_from_db()
        fa_ids = list(self.club.faculty_advisors.values_list("id", flat=True))
        self.assertNotIn(self.fa1.pk, fa_ids)
        self.assertIn(self.fa2.pk, fa_ids)

    def test_update_club_empty_faculty_advisor_ids_clears_all(self):
        """Sending faculty_advisor_ids=[] removes all FAs."""
        self.club.faculty_advisors.set([self.fa1, self.fa2])
        res = self.api_put(f"/api/v1/clubs/{self.club.pk}/", {
            "name": self.club.name,
            "faculty_advisor_ids": [],
        })
        self.assertEqual(res.status_code, 200)
        self.club.refresh_from_db()
        self.assertEqual(self.club.faculty_advisors.count(), 0)

    def test_one_fa_can_advise_multiple_clubs(self):
        """A single FA user can be assigned to multiple clubs."""
        club2 = make_club("Second Club")
        self.club.faculty_advisors.add(self.fa1)
        club2.faculty_advisors.add(self.fa1)
        self.assertEqual(self.fa1.advised_clubs.count(), 2)
