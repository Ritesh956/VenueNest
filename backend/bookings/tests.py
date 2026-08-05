import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import datetime
import json
import threading
import unittest
from importlib import import_module

from django.conf import settings
from django.db import connection, connections
from django.test import Client, TransactionTestCase

from tests_common import (
    SWVistaTestCase,
    make_user, make_venue, make_club, make_club_member,
    make_faculty_advisor, make_student_council, make_student_welfare, make_administration,
    make_security_head, make_ncc_user, make_placement_user,
    make_proposal, make_permission, make_role,
)
from users.constants import Roles
from venues.models import BlockedPeriod, VenueBlockedPeriod
from bookings.models import VenueBooking, BookingApproval, EquipmentRevisionRequest
from notifications.models import Notification
from bookings.workflows import get_workflow, get_expected_approver, is_final_stage


# ── Workflow unit tests (no HTTP) ─────────────────────────────────────────────

class WorkflowTests(SWVistaTestCase):
    def test_club_workflow_has_5_stages(self):
        self.assertEqual(len(get_workflow("club", is_outdoor=True)), 5)

    def test_club_indoor_workflow_has_4_stages(self):
        self.assertEqual(len(get_workflow("club", is_outdoor=False)), 4)

    def test_ncc_workflow_has_3_stages(self):
        self.assertEqual(len(get_workflow("ncc")), 3)

    def test_placement_workflow_has_3_stages(self):
        self.assertEqual(len(get_workflow("placement")), 3)

    def test_student_welfare_workflow_has_2_stages(self):
        self.assertEqual(len(get_workflow("student_welfare")), 2)

    def test_student_council_workflow_has_3_stages(self):
        self.assertEqual(len(get_workflow("student_council")), 3)

    def test_security_head_workflow_is_empty(self):
        self.assertEqual(get_workflow("security_head"), [])

    def test_expected_approver_club_stage0(self):
        self.assertEqual(get_expected_approver("club", 0, is_outdoor=True), Roles.FACULTY_ADVISOR)

    def test_expected_approver_club_stage1(self):
        self.assertEqual(get_expected_approver("club", 1, is_outdoor=True), Roles.STUDENT_COUNCIL)

    def test_expected_approver_club_stage2(self):
        self.assertEqual(get_expected_approver("club", 2, is_outdoor=True), Roles.STUDENT_WELFARE)

    def test_expected_approver_club_stage3(self):
        self.assertEqual(get_expected_approver("club", 3, is_outdoor=True), Roles.ADMINISTRATION)

    def test_expected_approver_club_stage4(self):
        self.assertEqual(get_expected_approver("club", 4, is_outdoor=True), Roles.SECURITY_HEAD)

    def test_expected_approver_club_indoor_stage4_is_none(self):
        self.assertIsNone(get_expected_approver("club", 4, is_outdoor=False))

    def test_expected_approver_ncc_stage0(self):
        self.assertEqual(get_expected_approver("ncc", 0), Roles.STUDENT_WELFARE)

    def test_expected_approver_ncc_stage1(self):
        self.assertEqual(get_expected_approver("ncc", 1), Roles.ADMINISTRATION)

    def test_expected_approver_ncc_stage2(self):
        self.assertEqual(get_expected_approver("ncc", 2), Roles.SECURITY_HEAD)

    def test_expected_approver_out_of_range(self):
        self.assertIsNone(get_expected_approver("club", 99, is_outdoor=True))

    def test_is_final_stage_club(self):
        self.assertFalse(is_final_stage("club", 0, is_outdoor=True))
        self.assertFalse(is_final_stage("club", 1, is_outdoor=True))
        self.assertFalse(is_final_stage("club", 2, is_outdoor=True))
        self.assertFalse(is_final_stage("club", 3, is_outdoor=True))
        self.assertTrue(is_final_stage("club", 4, is_outdoor=True))

    def test_is_final_stage_club_indoor(self):
        self.assertFalse(is_final_stage("club", 0, is_outdoor=False))
        self.assertFalse(is_final_stage("club", 1, is_outdoor=False))
        self.assertFalse(is_final_stage("club", 2, is_outdoor=False))
        self.assertTrue(is_final_stage("club", 3, is_outdoor=False))

    def test_is_final_stage_ncc(self):
        self.assertFalse(is_final_stage("ncc", 0))
        self.assertFalse(is_final_stage("ncc", 1))
        self.assertTrue(is_final_stage("ncc", 2))

    def test_is_final_stage_empty_workflow(self):
        self.assertTrue(is_final_stage("security_head", 0))


# ── Helpers ───────────────────────────────────────────────────────────────────

class BookingTestBase(SWVistaTestCase):
    """
    Common setup: creates one user per approver role, one club member, one venue.
    """

    def setUp(self):
        # Keep baseline approval-chain tests on the outdoor branch.
        self.venue = make_venue("Main Auditorium", is_outdoor=True)
        self.club = make_club("Engineering Club")

        self.club_member = make_club_member("cm_user", club=self.club)
        self.fa = make_faculty_advisor("fa_user")
        self.sc = make_student_council("sc_user")
        self.sw = make_student_welfare("sw_user")
        self.adm = make_administration("adm_user")
        self.sh = make_security_head("sh_user")
        self.ncc = make_ncc_user("ncc_user")
        self.placement = make_placement_user("place_user")

        self.club.faculty_advisors.add(self.fa)

    def _booking_payload(self, **overrides):
        base = {
            "venue": self.venue.pk,
            "event_type": VenueBooking.EVENT_PRACTICE,
            "purpose": "Practice session",
            "date": self.future_date(30),
            "end_date": self.future_date(30),
            "start_time": "10:00:00",
            "end_time": "12:00:00",
            "attendees": 20,
        }
        base.update(overrides)
        return base

    def _create_pending_club_booking(self):
        """Create a pending club booking and return it."""
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        pk = res.json()["id"]
        return VenueBooking.objects.get(pk=pk)


# ── Booking creation validation ───────────────────────────────────────────────

class BookingCreationValidationTests(BookingTestBase):
    def test_club_member_creates_pending_booking(self):
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertEqual(data["status"], VenueBooking.STATUS_PENDING)
        self.assertEqual(data["approval_stage"], 0)

    def test_security_head_booking_auto_approved(self):
        self.login_as(self.sh)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["status"], VenueBooking.STATUS_APPROVED)

    def test_unauthenticated_blocked(self):
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 401)

    def test_banned_club_blocks_booking(self):
        banned_club = make_club("Banned Org", banned=True)
        member = make_club_member("banned_cm", club=banned_club)
        self.login_as(member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(club=banned_club.pk))
        self.assertEqual(res.status_code, 400)
        self.assertIn("banned", res.json()["error"].lower())

    def test_event_type_needs_approved_proposal(self):
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            event_type=VenueBooking.EVENT_EVENT,
        ))
        self.assertEqual(res.status_code, 400)
        self.assertIn("proposal", res.json()["error"].lower())

    def test_event_type_with_pending_proposal_rejected(self):
        pending_proposal = make_proposal(self.club_member, status=0)
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            event_type=VenueBooking.EVENT_EVENT,
            proposal=pending_proposal.pk,
        ))
        self.assertEqual(res.status_code, 400)

    def test_event_type_with_approved_proposal_succeeds(self):
        approved_proposal = make_proposal(self.club_member, status=1)
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            event_type=VenueBooking.EVENT_EVENT,
            proposal=approved_proposal.pk,
        ))
        self.assertEqual(res.status_code, 201)

    def test_publicity_event_type_does_not_require_proposal(self):
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            event_type=VenueBooking.EVENT_PUBLICITY,
            proposal=None,
        ))
        self.assertEqual(res.status_code, 201)

    def test_blocked_period_prevents_booking(self):
        BlockedPeriod.objects.create(
            name="Fest Period",
            start_date=self.future_date_obj(28),
            end_date=self.future_date_obj(32),
        )
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            date=self.future_date(30),
            end_date=self.future_date(30),
        ))
        self.assertEqual(res.status_code, 400)
        # View returns "Bookings are not allowed during academic fest dates (…)"
        self.assertIn("not allowed", res.json()["error"].lower())

    def test_time_clash_prevents_second_booking(self):
        # First booking by security head (auto-approved, so overlaps checked)
        self.login_as(self.sh)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        # Second booking at same time by club member
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 400)
        self.assertIn("conflict", res.json()["error"].lower())

    def test_venue_blocked_period_prevents_booking(self):
        VenueBlockedPeriod.objects.create(
            venue=self.venue,
            name="Maintenance Window",
            start_date=self.future_date_obj(29),
            end_date=self.future_date_obj(31),
        )
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            date=self.future_date(30),
            end_date=self.future_date(30),
        ))
        self.assertEqual(res.status_code, 400)
        self.assertIn("blocked", res.json()["error"].lower())

    def test_allow_multiple_bookings_skips_clash(self):
        outdoor = make_venue("Sports Field", allow_multiple=True)
        self.login_as(self.sh)
        self.api_post("/api/v1/booking/create/", self._booking_payload(venue=outdoor.pk))
        # Second booking at same venue/time should succeed
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=outdoor.pk))
        self.assertEqual(res.status_code, 201)

    def test_nonexistent_venue_returns_404(self):
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=99999))
        self.assertEqual(res.status_code, 404)


# ── max_concurrent_bookings threshold tests ───────────────────────────────────

class MaxConcurrentBookingTests(BookingTestBase):
    """Tests for the max_concurrent_bookings threshold on venues."""

    def test_threshold_allows_bookings_up_to_limit(self):
        venue = make_venue("Threshold Hall", allow_multiple=True, max_concurrent=2)
        # First booking (count 0 → 1)
        self.login_as(self.sh)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.assertEqual(res.status_code, 201)
        # Second booking (count 1 → 2)
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.assertEqual(res.status_code, 201)
        # Third booking (count 2 >= 2 → rejected)
        self.login_as(self.ncc)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.assertEqual(res.status_code, 400)
        self.assertIn("fully booked", res.json()["error"].lower())

    def test_threshold_error_message_includes_limit(self):
        venue = make_venue("Capacity Hall", allow_multiple=True, max_concurrent=1)
        self.login_as(self.sh)
        self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.assertEqual(res.status_code, 400)
        self.assertIn("1", res.json()["error"])

    def test_threshold_takes_precedence_over_allow_multiple_bookings(self):
        # allow_multiple_bookings=True but max_concurrent=1 still enforces the cap
        venue = make_venue("Limited Multi Hall", allow_multiple=True, max_concurrent=1)
        self.login_as(self.sh)
        self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=venue.pk))
        self.assertEqual(res.status_code, 400)

    def test_change_venue_to_full_threshold_venue_rejected(self):
        booking = self._create_pending_club_booking()
        full_venue = make_venue("Full Venue", allow_multiple=True, max_concurrent=1)
        # Fill the slot at full_venue
        self.login_as(self.sh)
        self.api_post("/api/v1/booking/create/", self._booking_payload(venue=full_venue.pk))
        # Attempt to move booking to the now-full venue
        admin = make_user("admin_thresh_change", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": full_venue.pk,
            "reason": "Move to full threshold venue",
        })
        self.assertEqual(res.status_code, 400)
        self.assertIn("conflict", res.json()["error"].lower())

    def test_change_venue_to_threshold_venue_with_space_succeeds(self):
        booking = self._create_pending_club_booking()
        spacious_venue = make_venue("Spacious Venue", allow_multiple=True, max_concurrent=2)
        # Fill one of the two slots
        ncc2 = make_ncc_user("ncc_fill_user")
        self.login_as(ncc2)
        self.api_post("/api/v1/booking/create/", self._booking_payload(venue=spacious_venue.pk))
        # Moving booking to this venue should succeed (count=1 < 2)
        admin = make_user("admin_thresh_ok", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": spacious_venue.pk,
            "reason": "Move to venue with available slot",
        })
        self.assertEqual(res.status_code, 200)


class BookingVenueChangeTests(BookingTestBase):
    def test_admin_can_change_venue_for_pending_booking(self):
        booking = self._create_pending_club_booking()
        new_venue = make_venue("Alternative Hall")
        admin = make_user("admin_change", Roles.ADMIN)

        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": new_venue.pk,
            "reason": "Council needs the original venue for another event",
        })

        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.venue_id, new_venue.pk)

    def test_student_welfare_cannot_change_venue(self):
        booking = self._create_pending_club_booking()
        new_venue = make_venue("Alt Venue")

        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": new_venue.pk,
            "reason": "Trying without permission",
        })

        self.assertEqual(res.status_code, 403)

    def test_student_council_can_change_venue_for_pending_booking(self):
        booking = self._create_pending_club_booking()
        new_venue = make_venue("Council Alt Hall")

        self.login_as(self.sc)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": new_venue.pk,
            "reason": "Council requested venue swap",
        })

        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.venue_id, new_venue.pk)

    def test_change_venue_requires_non_empty_reason(self):
        booking = self._create_pending_club_booking()
        new_venue = make_venue("No Reason Hall")
        admin = make_user("admin_no_reason", Roles.ADMIN)

        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": new_venue.pk,
            "reason": "   ",
        })

        self.assertEqual(res.status_code, 400)

    def test_change_venue_rejects_if_target_venue_is_blocked(self):
        booking = self._create_pending_club_booking()
        blocked_venue = make_venue("Blocked Alt Venue")
        VenueBlockedPeriod.objects.create(
            venue=blocked_venue,
            name="Council Reserve",
            start_date=booking.date,
            end_date=booking.end_date,
        )
        self.login_as(self.sc)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": blocked_venue.pk,
            "reason": "Trying blocked venue",
        })
        self.assertEqual(res.status_code, 400)
        self.assertIn("blocked", res.json()["error"].lower())

    def test_change_venue_rejects_same_venue(self):
        booking = self._create_pending_club_booking()
        admin = make_user("admin_same_venue", Roles.ADMIN)

        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": booking.venue_id,
            "reason": "Testing same venue rejection",
        })

        self.assertEqual(res.status_code, 400)

    def test_change_venue_rejects_time_conflict_on_new_venue(self):
        booking = self._create_pending_club_booking()
        conflicting_venue = make_venue("Conflict Hall", allow_multiple=False)

        # existing pending booking in the target venue at same slot
        self.login_as(self.club_member)
        res_existing = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=conflicting_venue.pk,
            purpose="Existing conflicting booking",
        ))
        self.assertEqual(res_existing.status_code, 201)

        admin = make_user("admin_conflict", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": conflicting_venue.pk,
            "reason": "Move to conflicting hall",
        })

        self.assertEqual(res.status_code, 400)

    def test_change_venue_requires_pending_status(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_APPROVED
        booking.save()

        admin = make_user("admin_change2", Roles.ADMIN)
        new_venue = make_venue("Main Lawn")
        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": new_venue.pk,
            "reason": "Late logistics update",
        })
        self.assertEqual(res.status_code, 400)

    def test_change_venue_sends_notifications_to_stakeholders(self):
        booking = self._create_pending_club_booking()
        new_venue = make_venue("Council Chamber")

        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/", {"comments": "Initial approval"})

        self.login_as(self.sc)
        res = self.api_post(f"/api/v1/booking/change-venue/{booking.pk}/", {
            "venue": new_venue.pk,
            "reason": "Venue reallocation by council",
        })
        self.assertEqual(res.status_code, 200)

        notified_users = set(
            Notification.objects.filter(title="Booking Venue Changed").values_list("user__username", flat=True)
        )
        expected = {self.club_member.username, self.fa.username, self.sc.username, self.sw.username, self.adm.username, self.sh.username}
        self.assertTrue(expected.issubset(notified_users))


    # ── Approval workflow — 5-stage club ─────────────────────────────────────────

class ClubApprovalWorkflowTests(BookingTestBase):
    def test_full_5_stage_club_approval(self):
        booking = self._create_pending_club_booking()
        self.assertEqual(booking.status, VenueBooking.STATUS_PENDING)
        self.assertEqual(booking.approval_stage, 0)

        # Stage 0: FacultyAdvisor approves
        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/", {"comments": "OK"})
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 1)
        self.assertEqual(booking.status, VenueBooking.STATUS_PENDING)

        # Stage 1: StudentCouncil approves
        self.login_as(self.sc)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 2)

        # Stage 2: StudentWelfare approves
        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 3)

        # Stage 3: Administration approves
        self.login_as(self.adm)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 4)

        # Stage 4: SecurityHead — final stage
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_APPROVED)
        # 5 approval records should exist
        self.assertEqual(booking.approvals.count(), 5)

    def test_indoor_club_approval_finishes_at_administration(self):
        indoor_venue = make_venue("Indoor Hall", is_outdoor=False)
        self.login_as(self.club_member)
        create = self.api_post("/api/v1/booking/create/", self._booking_payload(venue=indoor_venue.pk))
        self.assertEqual(create.status_code, 201)
        booking = VenueBooking.objects.get(pk=create.json()["id"])

        self.login_as(self.fa)
        self.assertEqual(self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/").status_code, 200)
        self.login_as(self.sc)
        self.assertEqual(self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/").status_code, 200)
        self.login_as(self.sw)
        self.assertEqual(self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/").status_code, 200)

        self.login_as(self.adm)
        final = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(final.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_APPROVED)
        self.assertEqual(booking.approvals.count(), 4)

    def test_wrong_role_cannot_approve(self):
        booking = self._create_pending_club_booking()
        # SC tries to approve at stage 0 (FA expected)
        self.login_as(self.sc)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 403)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 0)

    def test_cannot_approve_already_approved_booking(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_APPROVED
        booking.save()
        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 400)

    def test_cannot_approve_cancelled_booking(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_CANCELLED
        booking.save()
        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 400)

    def test_approve_creates_booking_approval_record(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertTrue(
            BookingApproval.objects.filter(booking=booking, stage=0, approver=self.fa).exists()
        )

    def test_admin_approve_advances_only_current_stage(self):
        """Admin approving should move booking one stage forward, not fully approve it."""
        booking = self._create_pending_club_booking()
        self.assertEqual(booking.approval_stage, 0)

        admin = make_user("admin_approver", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/", {
            "comments": "Admin override"
        })
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 1)
        self.assertEqual(booking.status, VenueBooking.STATUS_PENDING)
        # Admin approval record exists at the stage it was called at
        self.assertTrue(
            BookingApproval.objects.filter(booking=booking, stage=0, approver=admin).exists()
        )

    def test_admin_reject_at_any_stage_fully_rejects(self):
        """Admin rejecting at any stage sets booking to REJECTED."""
        booking = self._create_pending_club_booking()
        admin = make_user("admin_rejecter", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Admin rejected"
        })
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_REJECTED)


# ── Approval workflow — 2-stage NCC ──────────────────────────────────────────

class NCCApprovalWorkflowTests(BookingTestBase):
    def test_ncc_3_stage_approval(self):
        # NCC creates booking
        self.login_as(self.ncc)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        booking = VenueBooking.objects.get(pk=res.json()["id"])
        self.assertEqual(booking.requester_type, "ncc")
        self.assertEqual(booking.approval_stage, 0)

        # Stage 0: StudentWelfare
        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 1)
        self.assertEqual(booking.status, VenueBooking.STATUS_PENDING)

        # Stage 1: Administration
        self.login_as(self.adm)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 2)

        # Stage 2: SecurityHead — final
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_APPROVED)

    def test_fa_cannot_approve_ncc_booking(self):
        """FA is not in the NCC approval chain."""
        self.login_as(self.ncc)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        booking = VenueBooking.objects.get(pk=res.json()["id"])

        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 403)


# ── Rejection tests ───────────────────────────────────────────────────────────

class BookingRejectionTests(BookingTestBase):
    def test_reject_requires_comments(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {})
        self.assertEqual(res.status_code, 400)

    def test_fa_can_reject_club_booking(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Venue not available."
        })
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_REJECTED)

    def test_wrong_role_cannot_reject(self):
        booking = self._create_pending_club_booking()
        # SC tries to reject at stage 0 (FA expected)
        self.login_as(self.sc)
        res = self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Not my call."
        })
        self.assertEqual(res.status_code, 403)

    def test_cannot_reject_already_approved(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_APPROVED
        booking.save()
        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Too late."
        })
        self.assertEqual(res.status_code, 400)

    def test_rejection_creates_approval_record(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Not suitable."
        })
        approval = BookingApproval.objects.get(booking=booking, stage=0)
        self.assertEqual(approval.status, BookingApproval.STATUS_REJECTED)

    def test_rejection_notification_includes_reason(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Insufficient notice period."
        })
        notif = Notification.objects.filter(user=self.club_member, title="Booking Rejected").first()
        self.assertIsNotNone(notif)
        self.assertIn("Insufficient notice period.", notif.message)

    def test_rejection_notifies_all_stakeholders(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/reject/{booking.pk}/", {
            "comments": "Not approved."
        })
        notified = set(
            Notification.objects.filter(title="Booking Rejected").values_list("user__username", flat=True)
        )
        # club booking workflow = FA, SC, SW, Administration, SH — all should be notified along with the requester
        expected = {self.club_member.username, self.fa.username, self.sc.username, self.sw.username, self.adm.username, self.sh.username}
        self.assertTrue(expected.issubset(notified))



# ── Equipment revision ────────────────────────────────────────────────────────

class EquipmentRevisionTests(BookingTestBase):
    """Tests for equipment requirement fields and SecurityHead revision flow."""

    def _ncc_booking_at_sh_stage(self):
        """Create an NCC pending booking and advance it past SW + Administration (to SH stage)."""
        self.login_as(self.ncc)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            date=self.future_date(45), end_date=self.future_date(45),
        ))
        self.assertEqual(res.status_code, 201)
        booking = VenueBooking.objects.get(pk=res.json()["id"])
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        booking.refresh_from_db()
        self.assertEqual(booking.approval_stage, 2)  # now at SH stage
        return booking

    # ── Equipment fields on create / update ───────────────────────────────

    def test_booking_stores_equipment_fields(self):
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            banners_required=5,
            posters_required=10,
            display_boards_required=2,
            information_desk_required=1,
            audio_visual_required=3,
            other_equipment="PA system",
        ))
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertEqual(data["banners_required"], 5)
        self.assertEqual(data["posters_required"], 10)
        self.assertEqual(data["display_boards_required"], 2)
        self.assertEqual(data["information_desk_required"], 1)
        self.assertEqual(data["audio_visual_required"], 3)
        self.assertEqual(data["other_equipment"], "PA system")

    def test_equipment_fields_default_to_zero(self):
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        data = res.json()
        for field in (
            "banners_required", "posters_required", "display_boards_required",
            "information_desk_required", "audio_visual_required",
        ):
            self.assertEqual(data[field], 0)
        self.assertEqual(data["other_equipment"], "")

    def test_requester_can_update_equipment_fields(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.ncc)
        res = self.api_put(f"/api/v1/booking/update/{booking.pk}/", {
            "banners_required": 3,
            "other_equipment": "Whiteboard",
        })
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.banners_required, 3)
        self.assertEqual(booking.other_equipment, "Whiteboard")

    # ── RequestEquipmentRevisionView ──────────────────────────────────────

    def test_sh_can_request_equipment_revision(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        res = self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Projector unavailable for 3 units. Please reduce."},
        )
        self.assertEqual(res.status_code, 201)
        # Booking must stay PENDING at the same stage — it is NOT rejected
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_PENDING)
        self.assertEqual(booking.approval_stage, 2)

    def test_equipment_revision_creates_record(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Reduce banners to 2."},
        )
        revision = EquipmentRevisionRequest.objects.get(booking=booking)
        self.assertEqual(revision.reason, "Reduce banners to 2.")
        self.assertEqual(revision.requested_by, self.sh)

    def test_equipment_revision_notifies_requester_with_reason(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Audio-visual setup unavailable."},
        )
        notif = Notification.objects.filter(
            user=self.ncc,
            title="Equipment Requirements Need Revision",
        ).first()
        self.assertIsNotNone(notif)
        self.assertIn("Audio-visual setup unavailable.", notif.message)

    def test_non_sh_cannot_request_equipment_revision(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sw)
        res = self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Not my call."},
        )
        self.assertEqual(res.status_code, 403)

    def test_equipment_revision_requires_reason(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        res = self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {},
        )
        self.assertEqual(res.status_code, 400)

    def test_equipment_revision_blocked_when_not_at_sh_stage(self):
        """Rejected when the booking is still awaiting a non-SH approver."""
        booking = self._create_pending_club_booking()  # club at FA stage (stage 0)
        self.login_as(self.sh)
        res = self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Wrong stage."},
        )
        self.assertEqual(res.status_code, 400)

    def test_sh_can_approve_after_equipment_revision(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Reduce AV units."},
        )
        # Requester updates equipment
        self.login_as(self.ncc)
        self.api_put(f"/api/v1/booking/update/{booking.pk}/", {"audio_visual_required": 1})
        # SH now approves
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_APPROVED)

    def test_sh_can_reject_after_equipment_revision(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Display board count is infeasible."},
        )
        # Requester updates (but SH still not satisfied)
        self.login_as(self.ncc)
        self.api_put(f"/api/v1/booking/update/{booking.pk}/", {"display_boards_required": 1})
        # SH rejects with a reason
        self.login_as(self.sh)
        res = self.api_post(
            f"/api/v1/booking-approval/reject/{booking.pk}/",
            {"comments": "Still cannot accommodate display boards."},
        )
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_REJECTED)

    def test_booking_response_includes_equipment_revisions(self):
        booking = self._ncc_booking_at_sh_stage()
        self.login_as(self.sh)
        self.api_post(
            f"/api/v1/booking-approval/request-equipment-revision/{booking.pk}/",
            {"reason": "Reduce posters."},
        )
        self.login_as(self.ncc)
        res = self.api_get(f"/api/v1/booking/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        revisions = res.json()["equipment_revisions"]
        self.assertEqual(len(revisions), 1)
        self.assertEqual(revisions[0]["reason"], "Reduce posters.")


# ── Priority conflict ─────────────────────────────────────────────────────────

class PriorityConflictTests(BookingTestBase):
    def test_higher_priority_overrides_lower_at_final_stage(self):
        """
        A club booking (priority=1) should override an already-approved NCC
        booking (priority=2) at the same venue/time when approved at the final stage.
        """
        # Create an NCC booking and get it fully approved first
        ncc_venue = make_venue("Conflict Hall")
        ncc_date = self.future_date(60)
        ncc_proposal = make_proposal(self.ncc, status=1)

        self.login_as(self.ncc)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=ncc_venue.pk,
            date=ncc_date,
            end_date=ncc_date,
            event_type=VenueBooking.EVENT_EVENT,
            proposal=ncc_proposal.pk,
        ))
        ncc_booking = VenueBooking.objects.get(pk=res.json()["id"])

        # Approve NCC through SW → Administration → SH
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_booking.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_booking.pk}/")
        self.login_as(self.sh)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_booking.pk}/")
        ncc_booking.refresh_from_db()
        self.assertEqual(ncc_booking.status, VenueBooking.STATUS_APPROVED)

        # Now create a club booking at the same venue/time
        club_member2 = make_club_member("cm2", club=self.club)
        club_proposal = make_proposal(club_member2, status=1)

        # Use allow_multiple venue so both requests can be created and resolved at final approval.
        multi_venue = make_venue("Multi Hall", allow_multiple=True)
        ncc_proposal_2 = make_proposal(self.ncc, status=1)

        self.login_as(club_member2)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=multi_venue.pk,
            date=ncc_date,
            end_date=ncc_date,
            event_type=VenueBooking.EVENT_EVENT,
            proposal=club_proposal.pk,
        ))
        club_booking = VenueBooking.objects.get(pk=res.json()["id"])

        # Also get an NCC booking approved at multi_venue
        self.login_as(self.ncc)
        ncc_res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=multi_venue.pk,
            date=ncc_date,
            end_date=ncc_date,
            event_type=VenueBooking.EVENT_EVENT,
            proposal=ncc_proposal_2.pk,
        ))
        ncc_b2 = VenueBooking.objects.get(pk=ncc_res.json()["id"])
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_b2.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_b2.pk}/")
        self.login_as(self.sh)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_b2.pk}/")
        ncc_b2.refresh_from_db()
        self.assertEqual(ncc_b2.status, VenueBooking.STATUS_APPROVED)

        # Run club booking through full 5-stage approval
        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.sc)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")

        club_booking.refresh_from_db()
        ncc_b2.refresh_from_db()

        # Club (priority=1) beats NCC (priority=2)
        self.assertEqual(club_booking.status, VenueBooking.STATUS_APPROVED)
        self.assertEqual(ncc_b2.status, VenueBooking.STATUS_REJECTED)

    def test_equal_priority_first_approved_wins(self):
        """If two NCC bookings conflict, the first approved one should win."""
        multi_venue = make_venue("Equal Hall", allow_multiple=True)
        ncc2 = make_ncc_user("ncc_user2")
        shared_date = self.future_date(90)
        ncc_proposal_1 = make_proposal(self.ncc, status=1)
        ncc_proposal_2 = make_proposal(ncc2, status=1)

        # First NCC booking
        self.login_as(self.ncc)
        res1 = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=multi_venue.pk,
            date=shared_date,
            end_date=shared_date,
            event_type=VenueBooking.EVENT_EVENT,
            proposal=ncc_proposal_1.pk,
        ))
        b1 = VenueBooking.objects.get(pk=res1.json()["id"])

        # Approve b1 first (SW → Administration → SH)
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{b1.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{b1.pk}/")
        self.login_as(self.sh)
        self.api_post(f"/api/v1/booking-approval/approve/{b1.pk}/")
        b1.refresh_from_db()
        self.assertEqual(b1.status, VenueBooking.STATUS_APPROVED)

        # Second NCC booking at same time
        self.login_as(ncc2)
        res2 = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=multi_venue.pk,
            date=shared_date,
            end_date=shared_date,
            event_type=VenueBooking.EVENT_EVENT,
            proposal=ncc_proposal_2.pk,
        ))
        b2 = VenueBooking.objects.get(pk=res2.json()["id"])

        # Approve b2 through pipeline
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{b2.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{b2.pk}/")
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{b2.pk}/")

        # b2 should be rejected (b1 has same priority, first approves wins)
        self.assertEqual(res.status_code, 409)
        b2.refresh_from_db()
        self.assertEqual(b2.status, VenueBooking.STATUS_REJECTED)
        b1.refresh_from_db()
        self.assertEqual(b1.status, VenueBooking.STATUS_APPROVED)


class NonEventFinalApprovalConflictTests(BookingTestBase):
    def test_publicity_uses_threshold_not_priority_on_final_approval(self):
        venue = make_venue("Publicity Threshold Hall", is_outdoor=True, allow_multiple=True, max_concurrent=3)
        shared_date = self.future_date(95)

        # Occupy one slot with an auto-approved Security Head booking.
        self.login_as(self.sh)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=venue.pk,
            date=shared_date,
            end_date=shared_date,
            event_type=VenueBooking.EVENT_PUBLICITY,
            purpose="Existing Publicity Slot",
        ))
        self.assertEqual(res.status_code, 201)

        # Club publicity booking should approve at final stage without rejecting existing booking.
        self.login_as(self.club_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=venue.pk,
            date=shared_date,
            end_date=shared_date,
            event_type=VenueBooking.EVENT_PUBLICITY,
            purpose="Club Publicity",
        ))
        self.assertEqual(res.status_code, 201)
        club_booking = VenueBooking.objects.get(pk=res.json()["id"])

        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.sc)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{club_booking.pk}/")
        self.assertEqual(res.status_code, 200)
        club_booking.refresh_from_db()
        self.assertEqual(club_booking.status, VenueBooking.STATUS_APPROVED)

        # Create another publicity booking while one slot is still available.
        ncc2 = make_ncc_user("ncc_publicity_threshold")
        self.login_as(ncc2)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            venue=venue.pk,
            date=shared_date,
            end_date=shared_date,
            event_type=VenueBooking.EVENT_PUBLICITY,
            purpose="NCC Publicity",
        ))
        self.assertEqual(res.status_code, 201)
        ncc_booking = VenueBooking.objects.get(pk=res.json()["id"])

        # Fill the final slot after the booking is created but before final approval.
        # Created directly to simulate an external capacity change after submission.
        VenueBooking.objects.create(
            requester=self.sh,
            requester_type="security_head",
            venue=venue,
            event_type=VenueBooking.EVENT_PUBLICITY,
            purpose="Late Capacity Filler",
            status=VenueBooking.STATUS_APPROVED,
            date=shared_date,
            end_date=shared_date,
            start_time="10:00:00",
            end_time="12:00:00",
            attendees=10,
            priority=VenueBooking.PRIORITY_CLUB,
        )

        self.login_as(self.sw)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_booking.pk}/")
        self.login_as(self.adm)
        self.api_post(f"/api/v1/booking-approval/approve/{ncc_booking.pk}/")
        self.login_as(self.sh)
        res = self.api_post(f"/api/v1/booking-approval/approve/{ncc_booking.pk}/")

        self.assertEqual(res.status_code, 409)
        self.assertIn("fully booked", res.json()["error"].lower())

        ncc_booking.refresh_from_db()
        self.assertEqual(ncc_booking.status, VenueBooking.STATUS_REJECTED)
        final_approval = BookingApproval.objects.get(booking=ncc_booking, stage=2)
        self.assertNotIn("priority conflict", final_approval.comments.lower())


# ── Cancel booking ────────────────────────────────────────────────────────────

class CancelBookingTests(BookingTestBase):
    def test_owner_can_cancel_own_booking(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.club_member)
        res = self.api_delete(f"/api/v1/booking/cancel/{booking.pk}/")
        self.assertEqual(res.status_code, 204)
        booking.refresh_from_db()
        self.assertEqual(booking.status, VenueBooking.STATUS_CANCELLED)

    def test_admin_can_cancel_any_booking(self):
        booking = self._create_pending_club_booking()
        admin = make_user("cancel_admin", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_delete(f"/api/v1/booking/cancel/{booking.pk}/")
        self.assertEqual(res.status_code, 204)

    def test_security_head_can_cancel_any(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.sh)
        res = self.api_delete(f"/api/v1/booking/cancel/{booking.pk}/")
        self.assertEqual(res.status_code, 204)

    def test_other_user_cannot_cancel(self):
        booking = self._create_pending_club_booking()
        other = make_user("other_canceller", Roles.NCC)
        self.login_as(other)
        res = self.api_delete(f"/api/v1/booking/cancel/{booking.pk}/")
        self.assertEqual(res.status_code, 403)

    def test_cannot_cancel_already_cancelled(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_CANCELLED
        booking.save()
        self.login_as(self.club_member)
        res = self.api_delete(f"/api/v1/booking/cancel/{booking.pk}/")
        self.assertEqual(res.status_code, 400)

    def test_cannot_cancel_rejected_booking(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_REJECTED
        booking.save()
        self.login_as(self.club_member)
        res = self.api_delete(f"/api/v1/booking/cancel/{booking.pk}/")
        self.assertEqual(res.status_code, 400)


class AdminDeleteApprovedBookingTests(BookingTestBase):
    def _create_approved_booking(self):
        self.login_as(self.sh)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        booking = VenueBooking.objects.get(pk=res.json()["id"])
        self.assertEqual(booking.status, VenueBooking.STATUS_APPROVED)
        return booking

    def test_admin_can_hard_delete_approved_booking(self):
        booking = self._create_approved_booking()
        admin = make_user("admin_delete_booking", Roles.ADMIN)
        self.login_as(admin)

        res = self.api_delete(f"/api/v1/booking/delete-approved/{booking.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(VenueBooking.objects.filter(pk=booking.pk).exists())

    def test_non_admin_cannot_hard_delete_approved_booking(self):
        booking = self._create_approved_booking()
        self.login_as(self.sw)

        res = self.api_delete(f"/api/v1/booking/delete-approved/{booking.pk}/")
        self.assertEqual(res.status_code, 403)
        self.assertTrue(VenueBooking.objects.filter(pk=booking.pk).exists())

    def test_admin_can_hard_delete_rejected_booking(self):
        """
        Admin should be able to delete rejected bookings (and any status).
        Create a booking and immediately reject it.
        """
        self.login_as(self.sh)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload())
        self.assertEqual(res.status_code, 201)
        booking = VenueBooking.objects.get(pk=res.json()["id"])
        # Reject it
        booking.status = VenueBooking.STATUS_REJECTED
        booking.save()
        
        admin = make_user("admin_delete_rejected_booking", Roles.ADMIN)
        self.login_as(admin)

        res = self.api_delete(f"/api/v1/booking/delete-approved/{booking.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(VenueBooking.objects.filter(pk=booking.pk).exists())


# ── Booking CRUD ──────────────────────────────────────────────────────────────

class BookingReadTests(BookingTestBase):
    def test_my_bookings_returns_own_only(self):
        booking = self._create_pending_club_booking()
        # Another user creates a booking
        self.login_as(self.ncc)
        self.api_post("/api/v1/booking/create/", self._booking_payload(
            date=self.future_date(50), end_date=self.future_date(50),
        ))
        # Check my bookings
        self.login_as(self.club_member)
        res = self.api_get("/api/v1/booking/my/")
        self.assertEqual(res.status_code, 200)
        ids = [b["id"] for b in res.json()]
        self.assertIn(booking.pk, ids)

    def test_all_bookings_requires_auth(self):
        res = self.api_get("/api/v1/booking/")
        self.assertEqual(res.status_code, 401)

    def test_all_bookings_for_fa_is_limited_to_mapped_clubs(self):
        own_booking = self._create_pending_club_booking()

        other_club = make_club("Literary Club")
        other_member = make_club_member("other_cm_all_bookings", club=other_club)
        self.login_as(other_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            club=other_club.pk,
            date=self.future_date(63),
            end_date=self.future_date(63),
        ))
        self.assertEqual(res.status_code, 201)
        other_booking_id = res.json()["id"]

        self.login_as(self.fa)
        res = self.api_get("/api/v1/booking/")
        self.assertEqual(res.status_code, 200)
        ids = {booking["id"] for booking in res.json()}
        self.assertIn(own_booking.pk, ids)
        self.assertNotIn(other_booking_id, ids)

    def test_booking_detail_returns_correct_data(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        res = self.api_get(f"/api/v1/booking/{booking.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["id"], booking.pk)

    def test_booking_detail_not_found(self):
        self.login_as(self.fa)
        res = self.api_get("/api/v1/booking/99999/")
        self.assertEqual(res.status_code, 404)


class PendingApprovalsViewTests(BookingTestBase):
    def test_fa_sees_club_stage0_bookings(self):
        self._create_pending_club_booking()
        self.login_as(self.fa)
        res = self.api_get("/api/v1/booking-approval/pending/")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertGreater(len(data), 0)
        for b in data:
            self.assertEqual(b["requester_type"], "club")
            self.assertEqual(b["approval_stage"], 0)

    def test_sw_sees_ncc_stage0_bookings(self):
        self.login_as(self.ncc)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            date=self.future_date(55), end_date=self.future_date(55),
        ))
        booking = VenueBooking.objects.get(pk=res.json()["id"])
        self.login_as(self.sw)
        res = self.api_get("/api/v1/booking-approval/pending/")
        self.assertEqual(res.status_code, 200)
        types = [b["requester_type"] for b in res.json()]
        self.assertIn("ncc", types)

    def test_club_member_sees_empty_pending_list(self):
        self._create_pending_club_booking()
        self.login_as(self.club_member)
        res = self.api_get("/api/v1/booking-approval/pending/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), [])

    def test_admin_sees_all_pending_bookings(self):
        """Admin gets every pending booking regardless of type or stage."""
        self._create_pending_club_booking()
        self.login_as(self.ncc)
        self.api_post("/api/v1/booking/create/", self._booking_payload(
            date=self.future_date(55), end_date=self.future_date(55),
        ))
        admin = make_user("admin_pending", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_get("/api/v1/booking-approval/pending/")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertGreaterEqual(len(data), 2)
        requester_types = {b["requester_type"] for b in data}
        self.assertIn("club", requester_types)
        self.assertIn("ncc", requester_types)

    def test_fa_only_sees_pending_for_mapped_clubs(self):
        own_booking = self._create_pending_club_booking()

        other_club = make_club("Arts Club")
        other_member = make_club_member("other_cm_pending", club=other_club)
        self.login_as(other_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            club=other_club.pk,
            date=self.future_date(60),
            end_date=self.future_date(60),
        ))
        self.assertEqual(res.status_code, 201)
        other_booking_id = res.json()["id"]

        self.login_as(self.fa)
        res = self.api_get("/api/v1/booking-approval/pending/")
        self.assertEqual(res.status_code, 200)
        ids = {booking["id"] for booking in res.json()}
        self.assertIn(own_booking.pk, ids)
        self.assertNotIn(other_booking_id, ids)


class FacultyAdvisorApprovalScopeTests(BookingTestBase):
    def test_fa_cannot_approve_unmapped_club_booking(self):
        other_club = make_club("Robotics Club")
        other_member = make_club_member("other_cm_approve", club=other_club)
        self.login_as(other_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            club=other_club.pk,
            date=self.future_date(61),
            end_date=self.future_date(61),
        ))
        self.assertEqual(res.status_code, 201)
        booking_id = res.json()["id"]

        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/approve/{booking_id}/", {"comments": "ok"})
        self.assertEqual(res.status_code, 403)

    def test_fa_cannot_reject_unmapped_club_booking(self):
        other_club = make_club("Drama Club")
        other_member = make_club_member("other_cm_reject", club=other_club)
        self.login_as(other_member)
        res = self.api_post("/api/v1/booking/create/", self._booking_payload(
            club=other_club.pk,
            date=self.future_date(62),
            end_date=self.future_date(62),
        ))
        self.assertEqual(res.status_code, 201)
        booking_id = res.json()["id"]

        self.login_as(self.fa)
        res = self.api_post(f"/api/v1/booking-approval/reject/{booking_id}/", {"comments": "not mapped"})
        self.assertEqual(res.status_code, 403)


class ApprovalHistoryTests(BookingTestBase):
    def test_approval_history_contains_own_approvals(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.fa)
        self.api_post(f"/api/v1/booking-approval/approve/{booking.pk}/")
        res = self.api_get("/api/v1/booking-approval/history/")
        self.assertEqual(res.status_code, 200)
        self.assertGreater(len(res.json()), 0)

    def test_history_is_empty_with_no_actions(self):
        self.login_as(self.sc)
        res = self.api_get("/api/v1/booking-approval/history/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), [])


class UpdateBookingTests(BookingTestBase):
    def test_owner_can_update_pending_booking(self):
        booking = self._create_pending_club_booking()
        self.login_as(self.club_member)
        res = self.api_put(f"/api/v1/booking/update/{booking.pk}/", {"purpose": "Updated Purpose"})
        self.assertEqual(res.status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.purpose, "Updated Purpose")

    def test_cannot_update_approved_booking(self):
        booking = self._create_pending_club_booking()
        booking.status = VenueBooking.STATUS_APPROVED
        booking.save()
        self.login_as(self.club_member)
        res = self.api_put(f"/api/v1/booking/update/{booking.pk}/", {"purpose": "Sneaky"})
        self.assertEqual(res.status_code, 400)

    def test_non_owner_cannot_update(self):
        booking = self._create_pending_club_booking()
        other = make_user("other_updater", Roles.NCC)
        self.login_as(other)
        res = self.api_put(f"/api/v1/booking/update/{booking.pk}/", {"purpose": "Hacked"})
        self.assertEqual(res.status_code, 403)


# ── Analytics ─────────────────────────────────────────────────────────────────

class MonthlyAnalyticsTests(BookingTestBase):
    """
    Legacy analytics tests updated for the new GET /api/v1/analytics/ endpoint.
    Detailed coverage lives in AnalyticsTests; this class keeps the original
    scenarios aligned with the old MonthlyAnalyticsView expectations.
    """

    URL = "/api/v1/analytics/"

    def setUp(self):
        super().setUp()
        # Give sw user the analytics.read permission so login_as(self.sw) works
        perm = make_permission("analytics", "read")
        self.sw.role.permissions.add(perm)
        self.sw.refresh_from_db()

    def _sw_login(self):
        self.login_as(self.sw)
        session = self.client.session
        session["permissions"] = self.sw.get_permissions_list()
        session.save()

    def test_analytics_requires_auth(self):
        res = self.api_get(self.URL, {"start_date": "2026-01-01", "end_date": "2026-12-31"})
        self.assertEqual(res.status_code, 401)

    def test_analytics_requires_permission(self):
        club_member2 = make_club_member("analytics_cm", club=self.club)
        self.login_as(club_member2)
        res = self.api_get(self.URL, {"start_date": "2026-01-01", "end_date": "2026-12-31"})
        self.assertEqual(res.status_code, 403)

    def test_analytics_works_without_date_params(self):
        """Date params are optional; the endpoint returns 200 with defaults."""
        self._sw_login()
        res = self.api_get(self.URL)
        self.assertEqual(res.status_code, 200)
        self.assertIn("total_bookings", res.json())

    def test_analytics_returns_booking_in_date_range(self):
        self._sw_login()
        approved_proposal = make_proposal(self.club_member, status=1)
        booking = VenueBooking.objects.create(
            requester=self.club_member,
            requester_type="club",
            venue=self.venue,
            club=self.club,
            proposal=approved_proposal,
            event_type=VenueBooking.EVENT_EVENT,
            purpose="Annual Showcase",
            status=VenueBooking.STATUS_APPROVED,
            date="2026-06-15",
            end_date="2026-06-15",
            start_time="10:00:00",
            end_time="14:00:00",
            attendees=100,
            priority=VenueBooking.PRIORITY_CLUB,
        )
        res = self.api_get(self.URL, {"start_date": "2026-06-01", "end_date": "2026-07-31"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["total_bookings"], 1)
        # Venue should appear in by_venue
        venue_names = [v["venue_name"] for v in data["by_venue"]]
        self.assertIn(self.venue.name, venue_names)
        _ = booking  # referenced above

    def test_analytics_invalid_date_format_returns_400(self):
        self._sw_login()
        res = self.api_get(self.URL, {"start_date": "not-a-date", "end_date": "2026-12-31"})
        self.assertEqual(res.status_code, 400)


# ── Booking Schedule ───────────────────────────────────────────────────────────

class BookingScheduleTests(BookingTestBase):

    def _make_booking(self, date, end_date=None, status=VenueBooking.STATUS_APPROVED, **kwargs):
        """Directly create a VenueBooking with the given dates (bypasses creation view)."""
        return VenueBooking.objects.create(
            requester=self.club_member,
            requester_type="club",
            venue=self.venue,
            club=self.club,
            event_type=VenueBooking.EVENT_PRACTICE,
            purpose="Schedule Test",
            status=status,
            date=date,
            end_date=end_date or date,
            start_time="10:00:00",
            end_time="12:00:00",
            attendees=10,
            priority=VenueBooking.PRIORITY_CLUB,
        )

    # ── Access control ────────────────────────────────────────────────────────

    def test_unauthenticated_returns_401(self):
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 401)

    def test_club_member_cannot_access(self):
        self.login_as(self.club_member)
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 403)

    def test_faculty_advisor_cannot_access(self):
        self.login_as(self.fa)
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 403)

    def test_ncc_cannot_access(self):
        self.login_as(self.ncc)
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 403)

    def test_security_head_can_access(self):
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 200)

    def test_student_welfare_can_access(self):
        self.login_as(self.sw)
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 200)

    def test_admin_can_access(self):
        admin = make_user("sched_admin", Roles.ADMIN)
        self.login_as(admin)
        res = self.api_get("/api/v1/booking/schedule/")
        self.assertEqual(res.status_code, 200)

    # ── Response shape ────────────────────────────────────────────────────────

    def test_response_has_correct_shape(self):
        target = self.future_date(30)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": target, "mode": "day"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        for key in ("mode", "start_date", "end_date", "count", "bookings"):
            self.assertIn(key, data)
        self.assertEqual(data["mode"], "day")
        self.assertEqual(data["start_date"], target)
        self.assertEqual(data["end_date"], target)
        self.assertIsInstance(data["bookings"], list)

    # ── Day mode ──────────────────────────────────────────────────────────────

    def test_day_mode_returns_booking_on_target_date(self):
        target = self.future_date(30)
        booking = self._make_booking(date=target)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": target, "mode": "day"})
        self.assertEqual(res.status_code, 200)
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertIn(booking.pk, ids)

    def test_day_mode_excludes_booking_on_different_date(self):
        target = self.future_date(30)
        other_booking = self._make_booking(date=self.future_date(40))
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": target, "mode": "day"})
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertNotIn(other_booking.pk, ids)

    def test_day_mode_includes_multiday_booking_spanning_target(self):
        """A booking that starts before and ends after the target day should be included."""
        target_obj = self.future_date_obj(30)
        before = (target_obj - datetime.timedelta(days=2)).isoformat()
        after = (target_obj + datetime.timedelta(days=2)).isoformat()
        booking = self._make_booking(date=before, end_date=after)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": target_obj.isoformat(), "mode": "day"})
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertIn(booking.pk, ids)

    def test_day_mode_includes_all_statuses(self):
        target = self.future_date(35)
        pending = self._make_booking(target, status=VenueBooking.STATUS_PENDING)
        approved = self._make_booking(target, status=VenueBooking.STATUS_APPROVED)
        rejected = self._make_booking(target, status=VenueBooking.STATUS_REJECTED)
        cancelled = self._make_booking(target, status=VenueBooking.STATUS_CANCELLED)
        self.login_as(self.sw)
        res = self.api_get("/api/v1/booking/schedule/", {"date": target, "mode": "day"})
        ids = [b["id"] for b in res.json()["bookings"]]
        for booking in (pending, approved, rejected, cancelled):
            self.assertIn(booking.pk, ids)

    def test_default_date_is_today(self):
        """Omitting the date param defaults to today."""
        today = datetime.date.today().isoformat()
        booking = self._make_booking(date=today)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"mode": "day"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["start_date"], today)
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertIn(booking.pk, ids)

    def test_day_mode_count_matches_bookings_length(self):
        target = self.future_date(32)
        self._make_booking(target)
        self._make_booking(target)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": target, "mode": "day"})
        data = res.json()
        self.assertEqual(data["count"], len(data["bookings"]))

    # ── Week mode ─────────────────────────────────────────────────────────────

    def test_week_mode_response_spans_7_days(self):
        start_obj = self.future_date_obj(50)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": start_obj.isoformat(), "mode": "week"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["start_date"], start_obj.isoformat())
        expected_end = (start_obj + datetime.timedelta(days=6)).isoformat()
        self.assertEqual(data["end_date"], expected_end)

    def test_week_mode_includes_bookings_across_the_window(self):
        """Bookings on day 1, day 4, and day 7 of the window should all appear."""
        start_obj = self.future_date_obj(50)
        b_day1 = self._make_booking(start_obj.isoformat())
        b_day4 = self._make_booking((start_obj + datetime.timedelta(days=3)).isoformat())
        b_day7 = self._make_booking((start_obj + datetime.timedelta(days=6)).isoformat())
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": start_obj.isoformat(), "mode": "week"})
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertIn(b_day1.pk, ids)
        self.assertIn(b_day4.pk, ids)
        self.assertIn(b_day7.pk, ids)

    def test_week_mode_excludes_booking_before_window(self):
        start_obj = self.future_date_obj(50)
        before = (start_obj - datetime.timedelta(days=1)).isoformat()
        outside = self._make_booking(before)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": start_obj.isoformat(), "mode": "week"})
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertNotIn(outside.pk, ids)

    def test_week_mode_excludes_booking_after_window(self):
        start_obj = self.future_date_obj(50)
        after = (start_obj + datetime.timedelta(days=7)).isoformat()
        outside = self._make_booking(after)
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": start_obj.isoformat(), "mode": "week"})
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertNotIn(outside.pk, ids)

    def test_week_mode_includes_multiday_booking_overlapping_window(self):
        """A booking that starts before the window and ends inside it should be included."""
        start_obj = self.future_date_obj(50)
        before = (start_obj - datetime.timedelta(days=2)).isoformat()
        inside = (start_obj + datetime.timedelta(days=2)).isoformat()
        booking = self._make_booking(date=before, end_date=inside)
        self.login_as(self.sw)
        res = self.api_get("/api/v1/booking/schedule/", {"date": start_obj.isoformat(), "mode": "week"})
        ids = [b["id"] for b in res.json()["bookings"]]
        self.assertIn(booking.pk, ids)

    # ── Validation ────────────────────────────────────────────────────────────

    def test_invalid_date_format_returns_400(self):
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": "31-03-2026"})
        self.assertEqual(res.status_code, 400)
        self.assertIn("date", res.json()["error"].lower())

    def test_invalid_mode_returns_400(self):
        self.login_as(self.sh)
        res = self.api_get("/api/v1/booking/schedule/", {"date": self.future_date(30), "mode": "month"})
        self.assertEqual(res.status_code, 400)
        self.assertIn("mode", res.json()["error"].lower())


# ── Analytics tests ───────────────────────────────────────────────────────────

class AnalyticsTests(BookingTestBase):
    """Tests for GET /api/v1/analytics/"""

    URL = "/api/v1/analytics/"

    def _make_booking_direct(
        self,
        date_str,
        status=VenueBooking.STATUS_APPROVED,
        event_type=VenueBooking.EVENT_PRACTICE,
        attendees=20,
        requester=None,
        requester_type=None,
        club=None,
        venue=None,
        **kwargs,
    ):
        """Create a VenueBooking directly in the DB with full field control."""
        d = datetime.date.fromisoformat(date_str)
        return VenueBooking.objects.create(
            requester=requester or self.club_member,
            requester_type=requester_type or VenueBooking.TYPE_CLUB,
            venue=venue or self.venue,
            club=club if club is not None else self.club,
            event_type=event_type,
            status=status,
            date=d,
            end_date=d,
            start_time=datetime.time(10, 0),
            end_time=datetime.time(12, 0),
            attendees=attendees,
            purpose="Analytics test booking",
            **kwargs,
        )

    def _call(self, extra_params=None):
        """Call analytics with a safe year-wide range covering 2026."""
        params = {"start_date": "2026-01-01", "end_date": "2026-12-31"}
        if extra_params:
            params.update(extra_params)
        return self.api_get(self.URL, params)

    def _narrow_call(self, date_str):
        """Call analytics filtered to a single specific date."""
        return self.api_get(self.URL, {"start_date": date_str, "end_date": date_str})

    # ── Access control ─────────────────────────────────────────────────────────

    def test_unauthenticated_returns_401(self):
        res = self.api_get(self.URL, {"start_date": "2026-01-01", "end_date": "2026-12-31"})
        self.assertEqual(res.status_code, 401)

    def test_club_member_returns_403(self):
        self.login_as(self.club_member)
        res = self._call()
        self.assertEqual(res.status_code, 403)

    def test_faculty_advisor_returns_403(self):
        self.login_as(self.fa)
        res = self._call()
        self.assertEqual(res.status_code, 403)

    def test_security_head_returns_403(self):
        self.login_as(self.sh)
        res = self._call()
        self.assertEqual(res.status_code, 403)

    def test_student_council_returns_403(self):
        self.login_as(self.sc)
        res = self._call()
        self.assertEqual(res.status_code, 403)

    def test_student_welfare_can_access(self):
        self.login_as(self.sw)
        res = self._call()
        self.assertEqual(res.status_code, 200)

    def test_admin_can_access(self):
        admin = make_user("analytics_admin", "Admin")
        self.login_as(admin)
        res = self._call()
        self.assertEqual(res.status_code, 200)

    def test_user_with_analytics_permission_can_access(self):
        perm = make_permission("analytics", "read")
        custom_role = make_role("AnalyticsRole")
        custom_role.permissions.add(perm)
        analyst = make_user("analyst_user", "AnalyticsRole")
        self.login_as(analyst)
        res = self._call()
        self.assertEqual(res.status_code, 200)

    # ── Date range validation ──────────────────────────────────────────────────

    def test_invalid_start_date_format_returns_400(self):
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "01/01/2026", "end_date": "2026-12-31"})
        self.assertEqual(res.status_code, 400)

    def test_invalid_end_date_format_returns_400(self):
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-01-01", "end_date": "31-12-2026"})
        self.assertEqual(res.status_code, 400)

    def test_start_after_end_returns_400(self):
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-12-31", "end_date": "2026-01-01"})
        self.assertEqual(res.status_code, 400)

    # ── Response structure ─────────────────────────────────────────────────────

    def test_response_has_all_expected_keys(self):
        self.login_as(self.sw)
        res = self._call()
        self.assertEqual(res.status_code, 200)
        for key in [
            "date_range", "total_bookings", "by_status", "by_month",
            "by_venue", "by_requester_type", "by_event_type", "top_clubs",
            "attendee_stats", "equipment_totals", "approval_turnaround",
            "equipment_revision_count",
        ]:
            self.assertIn(key, res.json(), msg=f"Missing key: {key}")

    def test_date_range_reflected_in_response(self):
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-03-01", "end_date": "2026-06-30"})
        self.assertEqual(res.status_code, 200)
        dr = res.json()["date_range"]
        self.assertEqual(dr["start"], "2026-03-01")
        self.assertEqual(dr["end"], "2026-06-30")

    def test_by_status_always_returns_all_four_entries(self):
        """All 4 status entries always returned, even with no bookings (count=0)."""
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2099-01-01", "end_date": "2099-12-31"})
        self.assertEqual(res.status_code, 200)
        by_status = res.json()["by_status"]
        self.assertEqual(len(by_status), 4)
        counts = {s["status"]: s["count"] for s in by_status}
        for label in ("Pending", "Approved", "Rejected", "Cancelled"):
            self.assertEqual(counts[label], 0)

    def test_empty_range_returns_zero_totals(self):
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2099-01-01", "end_date": "2099-12-31"})
        data = res.json()
        self.assertEqual(data["total_bookings"], 0)
        self.assertEqual(data["attendee_stats"]["total"], 0)
        self.assertEqual(data["equipment_revision_count"], 0)
        self.assertEqual(data["top_clubs"], [])
        self.assertEqual(data["by_month"], [])

    # ── Total count ────────────────────────────────────────────────────────────

    def test_total_bookings_counts_all_statuses_in_range(self):
        self._make_booking_direct("2026-09-10", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-09-10", status=VenueBooking.STATUS_REJECTED)
        self._make_booking_direct("2026-09-10", status=VenueBooking.STATUS_PENDING)
        self.login_as(self.sw)
        res = self._narrow_call("2026-09-10")
        self.assertEqual(res.json()["total_bookings"], 3)

    def test_date_range_excludes_bookings_outside(self):
        self._make_booking_direct("2026-06-15")       # inside narrow range
        self._make_booking_direct("2025-06-15")       # year before — excluded
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-06-10", "end_date": "2026-06-20"})
        self.assertEqual(res.json()["total_bookings"], 1)

    # ── By status ──────────────────────────────────────────────────────────────

    def test_by_status_counts_match_actual_bookings(self):
        self._make_booking_direct("2026-09-20", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-09-20", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-09-20", status=VenueBooking.STATUS_REJECTED)
        self.login_as(self.sw)
        res = self._narrow_call("2026-09-20")
        by_status = {s["status_code"]: s["count"] for s in res.json()["by_status"]}
        self.assertEqual(by_status[VenueBooking.STATUS_APPROVED], 2)
        self.assertEqual(by_status[VenueBooking.STATUS_REJECTED], 1)
        self.assertEqual(by_status[VenueBooking.STATUS_PENDING], 0)

    # ── Attendee stats ─────────────────────────────────────────────────────────

    def test_attendee_stats_total_avg_max(self):
        self._make_booking_direct("2026-07-15", attendees=10)
        self._make_booking_direct("2026-07-15", attendees=20)
        self._make_booking_direct("2026-07-15", attendees=30)
        self.login_as(self.sw)
        res = self._narrow_call("2026-07-15")
        stats = res.json()["attendee_stats"]
        self.assertEqual(stats["total"], 60)
        self.assertAlmostEqual(stats["avg"], 20.0)
        self.assertEqual(stats["max"], 30)

    # ── By venue ───────────────────────────────────────────────────────────────

    def test_by_venue_counts_per_venue(self):
        venue2 = make_venue("Sports Hall")
        self._make_booking_direct("2026-08-05")
        self._make_booking_direct("2026-08-05")
        self._make_booking_direct("2026-08-05", venue=venue2, club=None,
                                  requester_type=VenueBooking.TYPE_NCC,
                                  requester=self.ncc)
        self.login_as(self.sw)
        res = self._narrow_call("2026-08-05")
        by_venue = {v["venue_name"]: v["total"] for v in res.json()["by_venue"]}
        self.assertEqual(by_venue.get("Main Auditorium"), 2)
        self.assertEqual(by_venue.get("Sports Hall"), 1)

    def test_by_venue_status_breakdown(self):
        self._make_booking_direct("2026-08-10", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-08-10", status=VenueBooking.STATUS_REJECTED)
        self.login_as(self.sw)
        res = self._narrow_call("2026-08-10")
        venue_entry = next(
            v for v in res.json()["by_venue"] if v["venue_name"] == self.venue.name
        )
        self.assertEqual(venue_entry["approved"], 1)
        self.assertEqual(venue_entry["rejected"], 1)

    # ── By requester type ──────────────────────────────────────────────────────

    def test_by_requester_type_includes_multiple_types(self):
        self._make_booking_direct("2026-10-05")          # club
        self._make_booking_direct(
            "2026-10-05",
            requester=self.ncc,
            requester_type=VenueBooking.TYPE_NCC,
            club=None,
        )
        self.login_as(self.sw)
        res = self._narrow_call("2026-10-05")
        by_rt = {r["requester_type"]: r["count"] for r in res.json()["by_requester_type"]}
        self.assertEqual(by_rt.get("club"), 1)
        self.assertEqual(by_rt.get("ncc"), 1)

    def test_by_requester_type_has_human_readable_labels(self):
        self._make_booking_direct("2026-10-06")
        self.login_as(self.sw)
        res = self._narrow_call("2026-10-06")
        labels = {r["label"] for r in res.json()["by_requester_type"]}
        self.assertIn("Club", labels)

    # ── By event type ──────────────────────────────────────────────────────────

    def test_by_event_type_counts_are_correct(self):
        self._make_booking_direct("2026-11-10", event_type=VenueBooking.EVENT_PRACTICE)
        self._make_booking_direct("2026-11-10", event_type=VenueBooking.EVENT_PRACTICE)
        self._make_booking_direct("2026-11-10", event_type=VenueBooking.EVENT_GBM)
        self.login_as(self.sw)
        res = self._narrow_call("2026-11-10")
        by_et = {e["event_type"]: e["count"] for e in res.json()["by_event_type"]}
        self.assertEqual(by_et.get(VenueBooking.EVENT_PRACTICE), 2)
        self.assertEqual(by_et.get(VenueBooking.EVENT_GBM), 1)

    # ── Top clubs ──────────────────────────────────────────────────────────────

    def test_top_clubs_ordered_by_total(self):
        club2 = make_club("Second Club")
        cm2 = make_club_member("cm2_user", club=club2)
        # self.club: 3 bookings, club2: 1 booking
        for _ in range(3):
            self._make_booking_direct("2026-05-10")
        self._make_booking_direct("2026-05-10", club=club2, requester=cm2)
        self.login_as(self.sw)
        res = self._narrow_call("2026-05-10")
        clubs = res.json()["top_clubs"]
        self.assertGreaterEqual(len(clubs), 2)
        self.assertEqual(clubs[0]["club_name"], "Engineering Club")
        self.assertEqual(clubs[0]["total"], 3)

    def test_top_clubs_approved_count_correct(self):
        self._make_booking_direct("2026-05-15", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-05-15", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-05-15", status=VenueBooking.STATUS_REJECTED)
        self.login_as(self.sw)
        res = self._narrow_call("2026-05-15")
        club_entry = next(
            c for c in res.json()["top_clubs"] if c["club_name"] == "Engineering Club"
        )
        self.assertEqual(club_entry["approved"], 2)
        self.assertEqual(club_entry["rejected"], 1)

    # ── Equipment totals ───────────────────────────────────────────────────────

    def test_equipment_totals_only_count_approved_bookings(self):
        # Approved: counts
        self._make_booking_direct(
            "2026-04-20",
            status=VenueBooking.STATUS_APPROVED,
            banners_required=5,
            posters_required=3,
        )
        # Rejected: must NOT be counted
        self._make_booking_direct(
            "2026-04-20",
            status=VenueBooking.STATUS_REJECTED,
            banners_required=10,
            posters_required=10,
        )
        self.login_as(self.sw)
        res = self._narrow_call("2026-04-20")
        eq = res.json()["equipment_totals"]
        self.assertEqual(eq["banners"], 5)
        self.assertEqual(eq["posters"], 3)

    def test_equipment_totals_sum_across_multiple_bookings(self):
        self._make_booking_direct("2026-04-25", status=VenueBooking.STATUS_APPROVED,
                                  banners_required=2, audio_visual_required=1)
        self._make_booking_direct("2026-04-25", status=VenueBooking.STATUS_APPROVED,
                                  banners_required=3, audio_visual_required=2)
        self.login_as(self.sw)
        res = self._narrow_call("2026-04-25")
        eq = res.json()["equipment_totals"]
        self.assertEqual(eq["banners"], 5)
        self.assertEqual(eq["audio_visual"], 3)

    def test_equipment_totals_are_zero_when_none_requested(self):
        self._make_booking_direct("2026-04-26", status=VenueBooking.STATUS_APPROVED)
        self.login_as(self.sw)
        res = self._narrow_call("2026-04-26")
        eq = res.json()["equipment_totals"]
        for field in ("banners", "posters", "display_boards", "information_desk", "audio_visual"):
            self.assertEqual(eq[field], 0, msg=f"{field} should be 0")

    # ── Monthly trend ──────────────────────────────────────────────────────────

    def test_monthly_trend_groups_bookings_by_month(self):
        self._make_booking_direct("2026-03-10")
        self._make_booking_direct("2026-03-20")
        self._make_booking_direct("2026-04-05")
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-03-01", "end_date": "2026-04-30"})
        by_month = {(m["year"], m["month"]): m["total"] for m in res.json()["by_month"]}
        self.assertEqual(by_month.get((2026, 3)), 2)
        self.assertEqual(by_month.get((2026, 4)), 1)

    def test_monthly_trend_includes_status_breakdown(self):
        self._make_booking_direct("2026-03-25", status=VenueBooking.STATUS_APPROVED)
        self._make_booking_direct("2026-03-25", status=VenueBooking.STATUS_REJECTED)
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-03-01", "end_date": "2026-03-31"})
        by_month = res.json()["by_month"]
        mar = next((m for m in by_month if m["month"] == 3 and m["year"] == 2026), None)
        self.assertIsNotNone(mar)
        self.assertEqual(mar["approved"], 1)
        self.assertEqual(mar["rejected"], 1)

    def test_monthly_trend_month_label_format(self):
        self._make_booking_direct("2026-06-01")
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-06-01", "end_date": "2026-06-30"})
        by_month = res.json()["by_month"]
        jun = next(m for m in by_month if m["month"] == 6)
        self.assertEqual(jun["month_label"], "Jun 2026")

    # ── Equipment revision count ───────────────────────────────────────────────

    def test_equipment_revision_count_is_correct(self):
        booking = self._make_booking_direct("2026-06-25")
        EquipmentRevisionRequest.objects.create(
            booking=booking, requested_by=self.sh, reason="Reduce banners"
        )
        EquipmentRevisionRequest.objects.create(
            booking=booking, requested_by=self.sh, reason="Remove info desk"
        )
        self.login_as(self.sw)
        res = self._narrow_call("2026-06-25")
        self.assertEqual(res.json()["equipment_revision_count"], 2)

    def test_equipment_revision_count_excludes_revisions_outside_range(self):
        inside = self._make_booking_direct("2026-06-28")
        outside = self._make_booking_direct("2025-06-28")
        EquipmentRevisionRequest.objects.create(
            booking=inside, requested_by=self.sh, reason="Inside revision"
        )
        EquipmentRevisionRequest.objects.create(
            booking=outside, requested_by=self.sh, reason="Outside revision"
        )
        self.login_as(self.sw)
        res = self.api_get(self.URL, {"start_date": "2026-06-01", "end_date": "2026-07-31"})
        self.assertEqual(res.json()["equipment_revision_count"], 1)


# ── Concurrency / race-condition tests ────────────────────────────────────────

@unittest.skipUnless(
    connection.features.has_select_for_update,
    "select_for_update() compiles to a no-op on this backend (SQLite), so the "
    "serialisation under test does not exist here. Run against PostgreSQL.",
)
class ConcurrentBookingTests(TransactionTestCase):
    """
    Verifies that CreateBookingView serialises competing submissions for the
    same venue and slot, so a slot cannot be double-booked.

    Uses TransactionTestCase rather than TestCase: each worker thread gets its
    own database connection and the writes must really COMMIT. TestCase wraps
    the whole test in a single transaction that is rolled back, so threads
    would never observe each other's inserts and the race could not be
    reproduced.

    Guards the row lock added in CreateBookingView. With the
    select_for_update() removed, these tests fail — several threads pass the
    overlap check before any of them commits, and multiple bookings land on the
    same slot.
    """

    N_CONCURRENT = 50

    def setUp(self):
        self.venue = make_venue("Contended Auditorium", capacity=500, is_outdoor=True)
        self.club = make_club("Race Club")
        # One user per thread: distinct sessions, mirroring separate student
        # organisations submitting for the same slot at the same instant.
        self.users = [
            make_club_member(f"racer_{i}", club=self.club)
            for i in range(self.N_CONCURRENT)
        ]

    def _session_client(self, user):
        """Build a Client with a pre-saved session for `user`."""
        engine = import_module(settings.SESSION_ENGINE)
        session = engine.SessionStore()
        session["user_id"] = user.pk
        session["username"] = user.username
        session["role"] = user.role_name
        session["permissions"] = user.get_permissions_list()
        session.save()

        client = Client()
        client.cookies[settings.SESSION_COOKIE_NAME] = session.session_key
        return client

    def _payload(self):
        target = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
        return {
            "venue": self.venue.pk,
            "event_type": VenueBooking.EVENT_PRACTICE,
            "purpose": "Contended slot",
            "date": target,
            "end_date": target,
            "start_time": "10:00:00",
            "end_time": "12:00:00",
            "attendees": 20,
        }

    def _fire_concurrently(self):
        """
        Fire N_CONCURRENT POSTs at the same slot as simultaneously as possible.
        Returns the list of resulting status codes.
        """
        payload = json.dumps(self._payload())
        # Sessions are created up front so the barrier releases into the POST
        # itself, not into session setup.
        clients = [self._session_client(u) for u in self.users]

        barrier = threading.Barrier(self.N_CONCURRENT)
        results = []
        results_lock = threading.Lock()

        def worker(client):
            try:
                barrier.wait()
                res = client.post(
                    "/api/v1/booking/create/",
                    data=payload,
                    content_type="application/json",
                )
                with results_lock:
                    results.append(res.status_code)
            finally:
                # Each thread opened its own connection; leaking them across
                # threads breaks TransactionTestCase teardown.
                connections.close_all()

        threads = [threading.Thread(target=worker, args=(c,)) for c in clients]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=60)

        self.assertEqual(
            len(results), self.N_CONCURRENT,
            "some worker threads did not report a result (deadlock or timeout)",
        )
        return results

    def test_exclusive_venue_admits_exactly_one_booking(self):
        results = self._fire_concurrently()

        created = [s for s in results if s == 201]
        rejected = [s for s in results if s == 400]

        self.assertEqual(
            len(created), 1,
            f"expected exactly 1 winner out of {self.N_CONCURRENT}, got {len(created)}",
        )
        self.assertEqual(len(rejected), self.N_CONCURRENT - 1)
        self.assertEqual(
            VenueBooking.objects.filter(venue=self.venue).count(), 1,
            "slot was double-booked",
        )

    def test_threshold_venue_admits_exactly_max_concurrent(self):
        self.venue.allow_multiple_bookings = True
        self.venue.max_concurrent_bookings = 3
        self.venue.save(update_fields=["allow_multiple_bookings", "max_concurrent_bookings"])

        results = self._fire_concurrently()

        created = [s for s in results if s == 201]
        self.assertEqual(
            len(created), 3,
            f"threshold venue admitted {len(created)} bookings, expected exactly 3",
        )
        self.assertEqual(VenueBooking.objects.filter(venue=self.venue).count(), 3)
