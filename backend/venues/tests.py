import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tests_common import SWVistaTestCase, make_user, make_venue, make_faculty_advisor
from users.constants import Roles
from venues.models import Venue, BlockedPeriod, VenueBlockedPeriod


class VenueListCreateTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("venue_user", Roles.STUDENT_WELFARE)
        self.login_as(self.user)

    def test_unauthenticated_returns_401(self):
        self.logout()
        res = self.api_get("/api/v1/venue/")
        self.assertEqual(res.status_code, 401)

    def test_list_venues(self):
        make_venue("Hall A")
        make_venue("Hall B")
        res = self.api_get("/api/v1/venue/")
        self.assertEqual(res.status_code, 200)
        names = [v["name"] for v in res.json()]
        self.assertIn("Hall A", names)
        self.assertIn("Hall B", names)

    def test_create_venue(self):
        res = self.api_post("/api/v1/venue/", {
            "name": "New Hall",
            "capacity": 200,
            "address": "Campus Road",
            "is_outdoor": False,
            "allow_multiple_bookings": False,
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Venue.objects.filter(name="New Hall").exists())

    def test_create_venue_duplicate_name(self):
        make_venue("UniqueHall")
        res = self.api_post("/api/v1/venue/", {
            "name": "UniqueHall",
            "capacity": 50,
        })
        self.assertEqual(res.status_code, 400)

    def test_create_venue_missing_capacity(self):
        res = self.api_post("/api/v1/venue/", {"name": "No Capacity Hall"})
        self.assertEqual(res.status_code, 400)


class VenueDetailTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("venue_detail_user", Roles.ADMIN)
        self.login_as(self.user)
        self.venue = make_venue("Seminar Room")

    def test_get_venue(self):
        res = self.api_get(f"/api/v1/venue/{self.venue.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["name"], "Seminar Room")

    def test_get_nonexistent_venue(self):
        res = self.api_get("/api/v1/venue/99999/")
        self.assertEqual(res.status_code, 404)

    def test_update_venue(self):
        res = self.api_put(f"/api/v1/venue/{self.venue.pk}/", {"capacity": 300})
        self.assertEqual(res.status_code, 200)
        self.venue.refresh_from_db()
        self.assertEqual(self.venue.capacity, 300)

    def test_delete_venue(self):
        res = self.api_delete(f"/api/v1/venue/{self.venue.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Venue.objects.filter(pk=self.venue.pk).exists())


class BlockedPeriodTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("period_user", Roles.ADMIN)
        self.login_as(self.user)

    def test_create_blocked_period(self):
        res = self.api_post("/api/v1/blocked-periods/", {
            "name": "Revels 2026",
            "start_date": "2026-03-10",
            "end_date": "2026-03-15",
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(BlockedPeriod.objects.filter(name="Revels 2026").exists())

    def test_list_blocked_periods(self):
        BlockedPeriod.objects.create(name="Fest A", start_date="2026-04-01", end_date="2026-04-05")
        res = self.api_get("/api/v1/blocked-periods/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(any(b["name"] == "Fest A" for b in res.json()))

    def test_delete_blocked_period(self):
        bp = BlockedPeriod.objects.create(name="Fest B", start_date="2026-05-01", end_date="2026-05-03")
        res = self.api_delete(f"/api/v1/blocked-periods/{bp.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(BlockedPeriod.objects.filter(pk=bp.pk).exists())

    def test_unauthenticated_blocked(self):
        self.logout()
        res = self.api_get("/api/v1/blocked-periods/")
        self.assertEqual(res.status_code, 401)

    def test_student_welfare_can_manage_blocked_periods(self):
        self.user = make_user("period_sw", Roles.STUDENT_WELFARE)
        self.login_as(self.user)

        create_res = self.api_post("/api/v1/blocked-periods/", {
            "name": "SW Block",
            "start_date": "2026-06-01",
            "end_date": "2026-06-03",
        })
        self.assertEqual(create_res.status_code, 201)

        list_res = self.api_get("/api/v1/blocked-periods/")
        self.assertEqual(list_res.status_code, 200)
        self.assertTrue(any(b["name"] == "SW Block" for b in list_res.json()))

    def test_non_allowed_role_cannot_manage_blocked_periods(self):
        self.user = make_user("period_fa", Roles.FACULTY_ADVISOR)
        self.login_as(self.user)

        list_res = self.api_get("/api/v1/blocked-periods/")
        self.assertEqual(list_res.status_code, 403)

        create_res = self.api_post("/api/v1/blocked-periods/", {
            "name": "FA Block",
            "start_date": "2026-07-01",
            "end_date": "2026-07-03",
        })
        self.assertEqual(create_res.status_code, 403)


class VenueBlockedPeriodTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("venue_period_user", Roles.STUDENT_COUNCIL)
        self.login_as(self.user)
        self.venue = make_venue("Council Hall")

    def test_create_venue_blocked_period(self):
        res = self.api_post("/api/v1/venue-blocked-periods/", {
            "venue": self.venue.pk,
            "name": "Maintenance",
            "start_date": "2026-04-10",
            "end_date": "2026-04-12",
        })
        self.assertEqual(res.status_code, 201)
        self.assertTrue(VenueBlockedPeriod.objects.filter(venue=self.venue, name="Maintenance").exists())

    def test_list_venue_blocked_periods(self):
        VenueBlockedPeriod.objects.create(
            venue=self.venue,
            name="Electrical Work",
            start_date="2026-05-01",
            end_date="2026-05-02",
        )
        res = self.api_get("/api/v1/venue-blocked-periods/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(any(item["name"] == "Electrical Work" for item in res.json()))

    def test_delete_venue_blocked_period(self):
        blocked = VenueBlockedPeriod.objects.create(
            venue=self.venue,
            name="Deep Clean",
            start_date="2026-06-01",
            end_date="2026-06-03",
        )
        res = self.api_delete(f"/api/v1/venue-blocked-periods/{blocked.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(VenueBlockedPeriod.objects.filter(pk=blocked.pk).exists())

    def test_non_allowed_role_cannot_manage_venue_blocked_periods(self):
        self.logout()
        faculty = make_faculty_advisor("venue_period_fa")
        self.login_as(faculty)

        list_res = self.api_get("/api/v1/venue-blocked-periods/")
        self.assertIn(list_res.status_code, [401, 403])

        create_res = self.api_post("/api/v1/venue-blocked-periods/", {
            "venue": self.venue.pk,
            "name": "Should Fail",
            "start_date": "2026-07-01",
            "end_date": "2026-07-02",
        })
        self.assertIn(create_res.status_code, [401, 403])


class VenueBulkUploadTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("venue_bulk_admin", Roles.ADMIN)
        self.login_as(self.user)

    def _upload(self, csv_text):
        from django.core.files.uploadedfile import SimpleUploadedFile
        f = SimpleUploadedFile("venues.csv", csv_text.encode(), content_type="text/csv")
        return self.client.post("/api/v1/venue/bulk-upload/", {"file": f})

    def test_bulk_upload_creates_venues(self):
        csv_text = "name,address,capacity,description\nUpload Hall A,Block 1,150,Test hall\nUpload Hall B,Block 2,200,Another hall"
        res = self._upload(csv_text)
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        created = [r for r in results if r["status"] == "success"]
        self.assertEqual(len(created), 2)
        self.assertTrue(Venue.objects.filter(name="Upload Hall A").exists())
        self.assertTrue(Venue.objects.filter(name="Upload Hall B").exists())

    def test_bulk_upload_missing_required_columns(self):
        res = self._upload("name,description\nHall X,No address or capacity")
        self.assertEqual(res.status_code, 400)
        self.assertIn("missing", res.json()["error"].lower())

    def test_bulk_upload_duplicate_name_returns_error_row(self):
        make_venue("Dup Hall")
        res = self._upload("name,address,capacity,description\nDup Hall,Block 3,100,Duplicate")
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(results[0]["status"], "error")
        self.assertIn("already exists", results[0]["errors"])

    def test_bulk_upload_empty_name_row_returns_error(self):
        res = self._upload("name,address,capacity,description\n,Block 4,100,No name")
        self.assertEqual(res.status_code, 200)
        results = res.json()["results"]
        self.assertEqual(results[0]["status"], "error")

    def test_bulk_upload_unauthenticated(self):
        self.logout()
        res = self._upload("name,address,capacity,description\nHall Z,Somewhere,100,Test")
        self.assertEqual(res.status_code, 401)

    def test_bulk_upload_no_file(self):
        res = self.client.post("/api/v1/venue/bulk-upload/", {})
        self.assertEqual(res.status_code, 400)

    def test_csv_template_returns_csv(self):
        res = self.client.get("/api/v1/venue/csv-template/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "text/csv")
        content = res.content.decode()
        for col in ("name", "address", "capacity", "description"):
            self.assertIn(col, content)


class VenueMaxConcurrentTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("max_con_user", Roles.ADMIN)
        self.login_as(self.user)

    def _upload(self, csv_text):
        from django.core.files.uploadedfile import SimpleUploadedFile
        f = SimpleUploadedFile("venues.csv", csv_text.encode(), content_type="text/csv")
        return self.client.post("/api/v1/venue/bulk-upload/", {"file": f})

    def test_create_venue_with_max_concurrent_bookings(self):
        res = self.api_post("/api/v1/venue/", {
            "name": "Threshold Hall",
            "capacity": 200,
            "address": "Campus Road",
            "allow_multiple_bookings": True,
            "max_concurrent_bookings": 3,
        })
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["max_concurrent_bookings"], 3)
        self.assertTrue(Venue.objects.filter(name="Threshold Hall", max_concurrent_bookings=3).exists())

    def test_create_venue_without_max_concurrent_defaults_to_null(self):
        res = self.api_post("/api/v1/venue/", {
            "name": "No Threshold Hall",
            "capacity": 100,
            "address": "Block 2",
        })
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(res.json()["max_concurrent_bookings"])

    def test_update_venue_max_concurrent_bookings(self):
        venue = make_venue("Updatable Hall")
        res = self.api_put(f"/api/v1/venue/{venue.pk}/", {"max_concurrent_bookings": 5})
        self.assertEqual(res.status_code, 200)
        venue.refresh_from_db()
        self.assertEqual(venue.max_concurrent_bookings, 5)

    def test_venue_list_includes_max_concurrent_bookings_field(self):
        make_venue("Multi Hall", max_concurrent=4)
        res = self.api_get("/api/v1/venue/")
        self.assertEqual(res.status_code, 200)
        matching = [v for v in res.json() if v["name"] == "Multi Hall"]
        self.assertEqual(len(matching), 1)
        self.assertEqual(matching[0]["max_concurrent_bookings"], 4)

    def test_bulk_upload_with_max_concurrent_bookings(self):
        csv_text = (
            "name,address,capacity,description,is_outdoor,allow_multiple_bookings,max_concurrent_bookings\n"
            "Threshold Venue,Block 5,100,Threshold test,false,true,3"
        )
        res = self._upload(csv_text)
        self.assertEqual(res.status_code, 200)
        venue = Venue.objects.filter(name="Threshold Venue").first()
        self.assertIsNotNone(venue)
        self.assertEqual(venue.max_concurrent_bookings, 3)

    def test_bulk_upload_without_max_concurrent_creates_venue_with_null(self):
        csv_text = (
            "name,address,capacity,description,is_outdoor,allow_multiple_bookings,max_concurrent_bookings\n"
            "No Threshold Venue,Block 6,100,No threshold,false,false,"
        )
        res = self._upload(csv_text)
        self.assertEqual(res.status_code, 200)
        venue = Venue.objects.filter(name="No Threshold Venue").first()
        self.assertIsNotNone(venue)
        self.assertIsNone(venue.max_concurrent_bookings)

    def test_csv_template_includes_max_concurrent_bookings_column(self):
        res = self.client.get("/api/v1/venue/csv-template/")
        self.assertEqual(res.status_code, 200)
        content = res.content.decode()
        self.assertIn("max_concurrent_bookings", content)
