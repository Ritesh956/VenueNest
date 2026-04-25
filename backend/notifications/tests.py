import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tests_common import SWVistaTestCase, make_user
from users.constants import Roles
from notifications.models import Notification, ImportantDashboardMessage
from notifications.utils import create_notification


class NotificationListTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("notif_user", Roles.CLUB_MEMBER)
        self.other = make_user("other_notif_user", Roles.CLUB_MEMBER)
        self.login_as(self.user)

    def test_lists_own_notifications_only(self):
        create_notification(self.user, "Title A", "Message A")
        create_notification(self.user, "Title B", "Message B")
        create_notification(self.other, "Other Title", "Other Message")
        res = self.api_get("/api/v1/notifications/")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data), 2)
        titles = [n["title"] for n in data]
        self.assertIn("Title A", titles)
        self.assertIn("Title B", titles)
        self.assertNotIn("Other Title", titles)

    def test_unauthenticated_blocked(self):
        self.logout()
        res = self.api_get("/api/v1/notifications/")
        self.assertEqual(res.status_code, 401)

    def test_empty_list_when_no_notifications(self):
        res = self.api_get("/api/v1/notifications/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), [])


class MarkNotificationReadTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("read_user", Roles.CLUB_MEMBER)
        self.login_as(self.user)
        self.notif = create_notification(self.user, "Unread", "Please read me")

    def test_mark_own_notification_read(self):
        res = self.api_post(f"/api/v1/notifications/{self.notif.pk}/read/")
        self.assertEqual(res.status_code, 200)
        self.notif.refresh_from_db()
        self.assertTrue(self.notif.is_read)

    def test_cannot_mark_others_notification_read(self):
        other = make_user("other_read", Roles.CLUB_MEMBER)
        other_notif = create_notification(other, "Not mine", "Mine")
        res = self.api_post(f"/api/v1/notifications/{other_notif.pk}/read/")
        # Should return 404 (not found for this user) or 403
        self.assertIn(res.status_code, [403, 404])

    def test_mark_nonexistent_notification(self):
        res = self.api_post("/api/v1/notifications/99999/read/")
        self.assertEqual(res.status_code, 404)


class CreateNotificationUtilTests(SWVistaTestCase):
    """Unit tests for the create_notification utility."""

    def test_creates_notification_in_db(self):
        user = make_user("util_user", Roles.SECURITY_HEAD)
        notif = create_notification(user, "Test Title", "Test Message")
        self.assertIsNotNone(notif.pk)
        self.assertEqual(notif.user, user)
        self.assertEqual(notif.title, "Test Title")
        self.assertEqual(notif.message, "Test Message")
        self.assertFalse(notif.is_read)

    def test_notification_unread_by_default(self):
        user = make_user("unread_util_user", Roles.CLUB_MEMBER)
        notif = create_notification(user, "T", "M")
        self.assertFalse(notif.is_read)
        self.assertIsNotNone(notif.created_at)


class ImportantDashboardMessageListTests(SWVistaTestCase):
    def setUp(self):
        self.club_member = make_user("important_member", Roles.CLUB_MEMBER)
        self.admin = make_user("important_admin", Roles.ADMIN)

    def test_club_member_gets_active_messages_only(self):
        self.login_as(self.admin)
        ImportantDashboardMessage.objects.create(
            title="Critical Alert",
            message="Critical message",
            priority=ImportantDashboardMessage.PRIORITY_CRITICAL,
            is_active=True,
            created_by=self.admin,
        )
        ImportantDashboardMessage.objects.create(
            title="Inactive Alert",
            message="Should not be shown",
            priority=ImportantDashboardMessage.PRIORITY_HIGH,
            is_active=False,
            created_by=self.admin,
        )

        self.login_as(self.club_member)
        res = self.api_get("/api/v1/dashboard-important-messages/")

        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]["title"], "Critical Alert")
        self.assertEqual(data[0]["priority_label"], "Critical")

    def test_non_club_member_gets_empty_list(self):
        self.login_as(self.admin)
        ImportantDashboardMessage.objects.create(
            title="Admin only test",
            message="Message",
            priority=ImportantDashboardMessage.PRIORITY_HIGH,
            is_active=True,
            created_by=self.admin,
        )
        res = self.api_get("/api/v1/dashboard-important-messages/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), [])

    def test_unauthenticated_is_blocked(self):
        res = self.api_get("/api/v1/dashboard-important-messages/")
        self.assertEqual(res.status_code, 401)


class AdminImportantDashboardMessageManagementTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("msg_admin", Roles.ADMIN)
        self.club_member = make_user("msg_member", Roles.CLUB_MEMBER)

    def test_admin_can_create_message(self):
        self.login_as(self.admin)
        res = self.api_post(
            "/api/v1/admin/dashboard-important-messages/",
            {
                "title": "Urgent Update",
                "message": "Please check dashboard updates.",
                "priority": ImportantDashboardMessage.PRIORITY_CRITICAL,
                "is_active": True,
            },
        )

        self.assertEqual(res.status_code, 201)
        self.assertEqual(ImportantDashboardMessage.objects.count(), 1)
        msg = ImportantDashboardMessage.objects.first()
        self.assertEqual(msg.created_by, self.admin)

    def test_non_admin_cannot_create_message(self):
        self.login_as(self.club_member)
        res = self.api_post(
            "/api/v1/admin/dashboard-important-messages/",
            {
                "title": "Not allowed",
                "message": "Nope",
                "priority": ImportantDashboardMessage.PRIORITY_HIGH,
            },
        )
        self.assertEqual(res.status_code, 403)

    def test_admin_can_delete_message(self):
        self.login_as(self.admin)
        msg = ImportantDashboardMessage.objects.create(
            title="Delete me",
            message="Temporary",
            priority=ImportantDashboardMessage.PRIORITY_HIGH,
            created_by=self.admin,
        )

        res = self.api_delete(f"/api/v1/admin/dashboard-important-messages/{msg.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(ImportantDashboardMessage.objects.filter(pk=msg.pk).exists())
