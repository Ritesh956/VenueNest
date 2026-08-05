import logging
from datetime import date, timedelta
from django.db import transaction
from django.db.models import Avg, Count, F, Max, Min, Q, Sum
from django.db.models.functions import TruncMonth
from rest_framework.views import APIView
from rest_framework.response import Response

from .models import VenueBooking, BookingApproval, EquipmentRevisionRequest
from .serializers import (
    VenueBookingSerializer,
    VenueBookingCreateSerializer,
    VenueBookingUpdateSerializer,
    BookingVenueChangeSerializer,
    EquipmentRevisionRequestSerializer,
)
from .workflows import get_workflow, get_expected_approver, is_final_stage
from users.constants import Roles

logger = logging.getLogger("swvista")


# ── Helpers ──────────────────────────────────────────────────────────────────

def _get_requester_type(role_name):
    """Map a role name to the booking requester_type string."""
    return {
        Roles.CLUB_MEMBER: "club",
        Roles.NCC: "ncc",
        Roles.PLACEMENT: "placement",
        Roles.STUDENT_WELFARE: "student_welfare",
        Roles.STUDENT_COUNCIL: "student_council",
        Roles.ADMINISTRATION: "administration",
        Roles.SECURITY_HEAD: "security_head",
    }.get(role_name, "club")


def _get_priority(requester_type):
    return {
        "club": VenueBooking.PRIORITY_CLUB,
        "ncc": VenueBooking.PRIORITY_NCC,
        "placement": VenueBooking.PRIORITY_PLACEMENT,
    }.get(requester_type, VenueBooking.PRIORITY_CLUB)


def _has_time_overlap(booking, venue, date, end_date, start_time, end_time):
    """
    Return queryset of pending/approved bookings at the same venue that overlap
    in both date range and time range with the given parameters.
    Excludes bookings with status REJECTED or CANCELLED.
    """
    return VenueBooking.objects.filter(
        venue=venue,
        status__in=[VenueBooking.STATUS_PENDING, VenueBooking.STATUS_APPROVED],
    ).filter(
        Q(date__lte=end_date) & Q(end_date__gte=date)
    ).filter(
        Q(start_time__lt=end_time) & Q(end_time__gt=start_time)
    )


def _get_overlapping_venue_block(venue, start_date, end_date):
    from venues.models import VenueBlockedPeriod

    return VenueBlockedPeriod.objects.filter(
        venue=venue,
        start_date__lte=end_date,
        end_date__gte=start_date,
    ).first()


def _notify(user, title, message):
    from notifications.utils import create_notification
    try:
        create_notification(user, title, message)
    except Exception as e:
        logger.warning(f"Failed to create notification for {user.username}: {e}")


def _notify_approval_complete(booking):
    """Notify requester and all approvers that a booking was approved."""
    _notify(
        booking.requester,
        "Booking Approved",
        f"Your booking for '{booking.purpose}' at {booking.venue.name} has been approved.",
    )
    for approval in booking.approvals.select_related("approver").all():
        if approval.approver and approval.approver != booking.requester:
            _notify(
                approval.approver,
                "Booking Approved",
                f"Booking '{booking.purpose}' at {booking.venue.name} has been fully approved.",
            )


def _notify_rejection(booking, reason):
    """Notify all booking stakeholders of rejection, including the reason."""
    base_msg = f"Booking '{booking.purpose}' at {booking.venue.name} has been rejected. Reason: {reason}"

    _notify(
        booking.requester,
        "Booking Rejected",
        f"Your {base_msg}",
    )
    for stakeholder in _collect_booking_stakeholders(booking):
        if stakeholder == booking.requester:
            continue
        _notify(
            stakeholder,
            "Booking Rejected",
            base_msg,
        )


def _notify_priority_conflict(booking):
    """Notify a requester that their booking was overridden due to a priority conflict."""
    _notify(
        booking.requester,
        "Booking Cancelled — Priority Conflict",
        f"Your booking for '{booking.purpose}' at {booking.venue.name} was cancelled because "
        f"a higher-priority booking was approved for the same slot.",
    )


def _collect_booking_stakeholders(booking):
    from users.models import User

    stakeholder_ids = {booking.requester_id}

    approver_ids = booking.approvals.exclude(approver_id__isnull=True).values_list("approver_id", flat=True)
    stakeholder_ids.update(approver_ids)

    workflow_roles = get_workflow(booking.requester_type, is_outdoor=booking.venue.is_outdoor)
    if workflow_roles:
        workflow_user_ids = User.objects.filter(role__name__in=workflow_roles).values_list("id", flat=True)
        stakeholder_ids.update(workflow_user_ids)

    return User.objects.filter(id__in=stakeholder_ids)


def _is_faculty_advisor_mapped_to_booking(user, booking):
    if not booking.club_id:
        return False
    return user.advised_clubs.filter(pk=booking.club_id).exists()


# ── Booking CRUD ──────────────────────────────────────────────────────────────

class MyBookingsView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        bookings = VenueBooking.objects.filter(
            requester_id=request.session["user_id"]
        ).select_related("venue", "club", "proposal").prefetch_related("approvals")
        return Response(VenueBookingSerializer(bookings, many=True).data)


class AllBookingsView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        role = request.session.get("role")
        bookings = VenueBooking.objects.select_related("venue", "club", "proposal", "requester").prefetch_related("approvals")

        # Faculty Advisor: only see bookings for their club
        if role == Roles.FACULTY_ADVISOR:
            from users.models import User
            try:
                user = User.objects.get(pk=request.session["user_id"])
                bookings = bookings.filter(club__faculty_advisors=user)
            except Exception:
                bookings = bookings.none()

        return Response(VenueBookingSerializer(bookings, many=True).data)


class BookingDetailView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            booking = VenueBooking.objects.select_related("venue", "club", "proposal", "requester").prefetch_related("approvals").get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)
        return Response(VenueBookingSerializer(booking).data)


class CreateBookingView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        serializer = VenueBookingCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        data = serializer.validated_data

        from users.models import User
        from venues.models import Venue, BlockedPeriod
        from clubs.models import Club
        from proposals.models import Proposal

        try:
            user = User.objects.select_related("role").get(pk=request.session["user_id"])
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        role_name = user.role_name or ""
        requester_type = _get_requester_type(role_name)

        # -- Venue --
        try:
            venue = Venue.objects.get(pk=data["venue"])
        except Venue.DoesNotExist:
            return Response({"error": "Venue not found."}, status=404)

        # -- Club (for club members) --
        club = None
        if data.get("club"):
            try:
                club = Club.objects.get(pk=data["club"])
            except Club.DoesNotExist:
                return Response({"error": "Club not found."}, status=404)
        elif requester_type == "club":
            # Try to get the club from the user's profile
            try:
                club = user.club_member_profile.club
            except Exception:
                pass

        # -- Club Ban check --
        if club and club.is_banned:
            return Response(
                {"error": f"Club '{club.name}' is banned. Bookings are not allowed for banned clubs."},
                status=400,
            )

        # -- Proposal --
        proposal = None
        if data.get("proposal"):
            try:
                proposal = Proposal.objects.get(pk=data["proposal"])
            except Proposal.DoesNotExist:
                return Response({"error": "Proposal not found."}, status=404)

        # -- Event type 2 requires an approved proposal --
        if data["event_type"] == VenueBooking.EVENT_EVENT:
            if not proposal:
                return Response(
                    {"error": "Booking type 'Event' requires a linked approved proposal."},
                    status=400,
                )
            if proposal.status != Proposal.STATUS_APPROVED:
                return Response(
                    {"error": "The linked proposal must be approved before creating an Event booking."},
                    status=400,
                )

        # -- Blocked Period check --
        booking_date = data["date"]
        booking_end_date = data["end_date"]
        blocked = BlockedPeriod.objects.filter(
            start_date__lte=booking_end_date,
            end_date__gte=booking_date,
        ).first()
        if blocked:
            return Response(
                {"error": f"Bookings are not allowed during academic fest dates ({blocked.name})."},
                status=400,
            )

        venue_blocked = _get_overlapping_venue_block(venue, booking_date, booking_end_date)
        if venue_blocked:
            return Response(
                {"error": f"Venue '{venue.name}' is blocked for '{venue_blocked.name}' between {venue_blocked.start_date} and {venue_blocked.end_date}."},
                status=400,
            )

        priority = _get_priority(requester_type)

        with transaction.atomic():
            # Lock the venue row for the rest of this transaction. Competing
            # submissions for the same venue block here until the lock holder
            # commits, so the clash check below always sees every booking that
            # has already been committed.
            #
            # This must wrap the check *and* the insert: on its own the
            # check-then-create sequence is racy — two concurrent requests can
            # both pass the overlap check and both insert, double-booking the slot.
            #
            # NOTE: select_for_update() is a silent no-op on SQLite
            # (has_select_for_update = False). Real serialisation requires the
            # PostgreSQL backend — see ConcurrentBookingTests.
            venue = Venue.objects.select_for_update().get(pk=venue.pk)
            workflow = get_workflow(requester_type, is_outdoor=venue.is_outdoor)

            # -- Time clash check (must stay inside the lock) --
            if venue.max_concurrent_bookings is not None:
                # Threshold mode: allow up to N concurrent bookings
                overlapping_count = _has_time_overlap(
                    None, venue,
                    booking_date, booking_end_date,
                    data["start_time"], data["end_time"],
                ).count()
                if overlapping_count >= venue.max_concurrent_bookings:
                    return Response(
                        {"error": f"Venue is fully booked for this slot (max {venue.max_concurrent_bookings} concurrent bookings allowed)."},
                        status=400,
                    )
            elif not venue.allow_multiple_bookings:
                # Exclusive mode: no overlapping bookings permitted
                conflicts = _has_time_overlap(
                    None, venue,
                    booking_date, booking_end_date,
                    data["start_time"], data["end_time"],
                )
                if conflicts.exists():
                    return Response(
                        {"error": "Time conflict: the venue is already booked for this time slot."},
                        status=400,
                    )
            # else: allow_multiple_bookings=True with no threshold → unlimited, skip check

            equipment = {
                "banners_required": data.get("banners_required", 0),
                "posters_required": data.get("posters_required", 0),
                "display_boards_required": data.get("display_boards_required", 0),
                "information_desk_required": data.get("information_desk_required", 0),
                "audio_visual_required": data.get("audio_visual_required", 0),
                "other_equipment": data.get("other_equipment", ""),
            }
            # SecurityHead: auto-approve immediately
            if requester_type == "security_head" or not workflow:
                booking = VenueBooking.objects.create(
                    requester=user,
                    requester_type=requester_type,
                    venue=venue,
                    club=club,
                    proposal=proposal,
                    event_type=data["event_type"],
                    purpose=data["purpose"],
                    description=data.get("description", ""),
                    approval_stage=0,
                    status=VenueBooking.STATUS_APPROVED,
                    date=booking_date,
                    end_date=booking_end_date,
                    start_time=data["start_time"],
                    end_time=data["end_time"],
                    attendees=data.get("attendees", 0),
                    priority=priority,
                    **equipment,
                )
                _notify(user, "Booking Auto-Approved", f"Your booking for '{booking.purpose}' at {venue.name} has been automatically approved.")
            else:
                booking = VenueBooking.objects.create(
                    requester=user,
                    requester_type=requester_type,
                    venue=venue,
                    club=club,
                    proposal=proposal,
                    event_type=data["event_type"],
                    purpose=data["purpose"],
                    description=data.get("description", ""),
                    approval_stage=0,
                    status=VenueBooking.STATUS_PENDING,
                    date=booking_date,
                    end_date=booking_end_date,
                    start_time=data["start_time"],
                    end_time=data["end_time"],
                    attendees=data.get("attendees", 0),
                    priority=priority,
                    **equipment,
                )
                _notify(user, "Booking Submitted", f"Your booking for '{booking.purpose}' at {venue.name} has been submitted and is awaiting approval.")

        logger.info(f"Booking {booking.pk} created by {user.username}")
        return Response(VenueBookingSerializer(booking).data, status=201)


class UpdateBookingView(APIView):
    authentication_classes = []
    permission_classes = []

    def put(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            booking = VenueBooking.objects.get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        role = request.session.get("role")
        user_id = request.session.get("user_id")

        # Only the requester (if still pending) or Admin can update
        is_admin = role == Roles.ADMIN
        is_owner = booking.requester_id == user_id
        if not is_admin and not is_owner:
            return Response({"error": "Permission denied."}, status=403)
        if not is_admin and booking.status != VenueBooking.STATUS_PENDING:
            return Response({"error": "Only pending bookings can be updated."}, status=400)

        serializer = VenueBookingUpdateSerializer(booking, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        serializer.save()
        return Response(VenueBookingSerializer(booking).data)


class CancelBookingView(APIView):
    authentication_classes = []
    permission_classes = []

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            booking = VenueBooking.objects.get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        role = request.session.get("role")
        user_id = request.session.get("user_id")
        can_cancel_any = role in (Roles.ADMIN, Roles.STUDENT_WELFARE, Roles.ADMINISTRATION, Roles.SECURITY_HEAD)
        is_owner = booking.requester_id == user_id

        if not can_cancel_any and not is_owner:
            return Response({"error": "Permission denied."}, status=403)
        if booking.status == VenueBooking.STATUS_REJECTED:
            return Response({"error": "Rejected bookings cannot be cancelled."}, status=400)
        if booking.status == VenueBooking.STATUS_CANCELLED:
            return Response({"error": "Booking is already cancelled."}, status=400)

        booking.status = VenueBooking.STATUS_CANCELLED
        booking.save()

        # Notify if cancelled by someone other than the requester
        if not is_owner:
            _notify(booking.requester, "Booking Cancelled", f"Your booking for '{booking.purpose}' at {booking.venue.name} was cancelled.")

        return Response(status=204)


class AdminDeleteApprovedBookingView(APIView):
    authentication_classes = []
    permission_classes = []

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") != Roles.ADMIN:
            return Response({"error": "Permission denied."}, status=403)

        try:
            booking = VenueBooking.objects.get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        booking.delete()
        return Response(status=204)


class ChangeBookingVenueView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        role = request.session.get("role")
        if role not in (Roles.ADMIN, Roles.STUDENT_COUNCIL):
            return Response({"error": "Permission denied."}, status=403)

        serializer = BookingVenueChangeSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        new_venue_id = serializer.validated_data["venue"]
        reason = serializer.validated_data["reason"].strip()
        if not reason:
            return Response({"error": "Reason is required."}, status=400)

        try:
            booking = VenueBooking.objects.select_related("venue", "requester").prefetch_related("approvals").get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        if booking.status != VenueBooking.STATUS_PENDING:
            return Response({"error": "Only pending bookings can have venue changed."}, status=400)

        from venues.models import Venue
        try:
            new_venue = Venue.objects.get(pk=new_venue_id)
        except Venue.DoesNotExist:
            return Response({"error": "Venue not found."}, status=404)

        if booking.venue_id == new_venue.pk:
            return Response({"error": "Booking is already assigned to this venue."}, status=400)

        venue_blocked = _get_overlapping_venue_block(new_venue, booking.date, booking.end_date)
        if venue_blocked:
            return Response(
                {"error": f"Venue '{new_venue.name}' is blocked for '{venue_blocked.name}' between {venue_blocked.start_date} and {venue_blocked.end_date}."},
                status=400,
            )

        if new_venue.max_concurrent_bookings is not None:
            overlapping_count = _has_time_overlap(
                booking,
                new_venue,
                booking.date,
                booking.end_date,
                booking.start_time,
                booking.end_time,
            ).exclude(pk=booking.pk).count()
            if overlapping_count >= new_venue.max_concurrent_bookings:
                return Response(
                    {"error": f"Time conflict: selected venue is fully booked for this slot (max {new_venue.max_concurrent_bookings} allowed)."},
                    status=400,
                )
        elif not new_venue.allow_multiple_bookings:
            conflicts = _has_time_overlap(
                booking,
                new_venue,
                booking.date,
                booking.end_date,
                booking.start_time,
                booking.end_time,
            ).exclude(pk=booking.pk)
            if conflicts.exists():
                return Response({"error": "Time conflict: selected venue is already booked for this slot."}, status=400)

        from users.models import User
        changed_by = User.objects.get(pk=request.session["user_id"])
        old_venue_name = booking.venue.name
        old_stakeholder_ids = set(_collect_booking_stakeholders(booking).values_list("id", flat=True))

        booking.venue = new_venue
        booking.save(update_fields=["venue", "updated_at"])
        new_stakeholder_ids = set(_collect_booking_stakeholders(booking).values_list("id", flat=True))

        notification_title = "Booking Venue Changed"
        notification_message = (
            f"Venue for booking '{booking.purpose}' was changed from '{old_venue_name}' "
            f"to '{new_venue.name}' by {changed_by.username}. Reason: {reason}"
        )

        for stakeholder in User.objects.filter(id__in=(old_stakeholder_ids | new_stakeholder_ids)):
            _notify(stakeholder, notification_title, notification_message)

        logger.info(
            "Booking %s venue changed from %s to %s by %s. Reason: %s",
            booking.pk,
            old_venue_name,
            new_venue.name,
            changed_by.username,
            reason,
        )
        return Response(VenueBookingSerializer(booking).data)


# ── Approval Engine ───────────────────────────────────────────────────────────

class ApproveBookingView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        try:
            booking = VenueBooking.objects.select_related("venue", "requester").prefetch_related("approvals").get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        if booking.status != VenueBooking.STATUS_PENDING:
            return Response({"error": "Booking is not pending approval."}, status=400)

        role = request.session.get("role")
        current_stage = booking.approval_stage
        expected_role = get_expected_approver(
            booking.requester_type,
            current_stage,
            is_outdoor=booking.venue.is_outdoor,
        )

        if not expected_role:
            return Response({"error": "Booking has no pending approval stage."}, status=400)
        if role != expected_role and role != Roles.ADMIN:
            return Response(
                {"error": f"You are not the expected approver at this stage. Expected: {expected_role}"},
                status=403,
            )

        from users.models import User
        try:
            approver = User.objects.get(pk=request.session["user_id"])
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        if role == Roles.FACULTY_ADVISOR and not _is_faculty_advisor_mapped_to_booking(approver, booking):
            return Response(
                {"error": "You can only approve bookings for clubs mapped to you."},
                status=403,
            )

        with transaction.atomic():
            BookingApproval.objects.create(
                booking=booking,
                approver=approver,
                stage=current_stage,
                status=BookingApproval.STATUS_APPROVED,
                comments=request.data.get("comments", ""),
            )

            workflow = get_workflow(booking.requester_type, is_outdoor=booking.venue.is_outdoor)
            final = is_final_stage(
                booking.requester_type,
                current_stage,
                is_outdoor=booking.venue.is_outdoor,
            )

            if not final:
                booking.approval_stage = current_stage + 1
                booking.save()
                logger.info(f"Booking {booking.pk} advanced to stage {booking.approval_stage}")
                return Response(VenueBookingSerializer(booking).data)

            # ── FINAL STAGE: run conflict check ──────────────────────────────
            conflicting = _has_time_overlap(
                booking, booking.venue,
                booking.date, booking.end_date,
                booking.start_time, booking.end_time,
            ).exclude(pk=booking.pk).filter(status=VenueBooking.STATUS_APPROVED)

            if booking.event_type != VenueBooking.EVENT_EVENT:
                if booking.venue.max_concurrent_bookings is not None:
                    if conflicting.count() >= booking.venue.max_concurrent_bookings:
                        booking.status = VenueBooking.STATUS_REJECTED
                        booking.save()
                        BookingApproval.objects.filter(booking=booking, stage=current_stage).update(
                            status=BookingApproval.STATUS_REJECTED,
                            comments=(
                                "Rejected because the venue reached its concurrent booking limit for this slot."
                            ),
                        )
                        _notify(
                            booking.requester,
                            "Booking Rejected",
                            (
                                f"Your booking for '{booking.purpose}' at {booking.venue.name} "
                                "was rejected because the venue is fully booked for that slot."
                            ),
                        )
                        return Response(
                            {
                                "error": (
                                    f"Booking rejected: venue is fully booked for this slot "
                                    f"(max {booking.venue.max_concurrent_bookings} concurrent bookings allowed)."
                                )
                            },
                            status=409,
                        )
                elif not booking.venue.allow_multiple_bookings and conflicting.exists():
                    booking.status = VenueBooking.STATUS_REJECTED
                    booking.save()
                    BookingApproval.objects.filter(booking=booking, stage=current_stage).update(
                        status=BookingApproval.STATUS_REJECTED,
                        comments="Rejected due to a time conflict with an existing approved booking.",
                    )
                    _notify(
                        booking.requester,
                        "Booking Rejected",
                        (
                            f"Your booking for '{booking.purpose}' at {booking.venue.name} "
                            "was rejected because the venue is already booked for that slot."
                        ),
                    )
                    return Response(
                        {"error": "Booking rejected due to a time conflict with an existing approved booking."},
                        status=409,
                    )

                booking.status = VenueBooking.STATUS_APPROVED
                booking.save()
                _notify_approval_complete(booking)
                logger.info(f"Booking {booking.pk} fully approved")
                return Response(VenueBookingSerializer(booking).data)

            for conflict in conflicting:
                if conflict.priority > booking.priority:
                    # Current booking has higher priority — reject the conflict
                    conflict.status = VenueBooking.STATUS_REJECTED
                    conflict.save()
                    _notify_priority_conflict(conflict)
                    logger.info(f"Booking {conflict.pk} overridden by higher-priority booking {booking.pk}")
                elif conflict.priority <= booking.priority:
                    # Existing booking has equal or higher priority — reject current
                    booking.status = VenueBooking.STATUS_REJECTED
                    booking.save()
                    BookingApproval.objects.filter(booking=booking, stage=current_stage).update(
                        status=BookingApproval.STATUS_REJECTED,
                        comments="Rejected due to priority conflict with an existing booking.",
                    )
                    _notify(booking.requester, "Booking Rejected", f"Your booking for '{booking.purpose}' at {booking.venue.name} was rejected due to a priority conflict.")
                    return Response({"error": "Booking rejected due to a priority conflict with an existing higher-priority booking."}, status=409)

            booking.status = VenueBooking.STATUS_APPROVED
            booking.save()

        _notify_approval_complete(booking)
        logger.info(f"Booking {booking.pk} fully approved")
        return Response(VenueBookingSerializer(booking).data)


class RejectBookingView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        comments = request.data.get("comments", "").strip()
        if not comments:
            return Response({"error": "Rejection comments are required."}, status=400)

        try:
            booking = VenueBooking.objects.select_related("venue", "requester").prefetch_related("approvals").get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        if booking.status != VenueBooking.STATUS_PENDING:
            return Response({"error": "Booking is not pending approval."}, status=400)

        role = request.session.get("role")
        current_stage = booking.approval_stage
        expected_role = get_expected_approver(
            booking.requester_type,
            current_stage,
            is_outdoor=booking.venue.is_outdoor,
        )

        if not expected_role:
            return Response({"error": "Booking has no pending approval stage."}, status=400)
        if role != expected_role and role != Roles.ADMIN:
            return Response(
                {"error": f"You are not the expected approver at this stage. Expected: {expected_role}"},
                status=403,
            )

        from users.models import User
        try:
            approver = User.objects.get(pk=request.session["user_id"])
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        if role == Roles.FACULTY_ADVISOR and not _is_faculty_advisor_mapped_to_booking(approver, booking):
            return Response(
                {"error": "You can only reject bookings for clubs mapped to you."},
                status=403,
            )

        with transaction.atomic():
            BookingApproval.objects.create(
                booking=booking,
                approver=approver,
                stage=current_stage,
                status=BookingApproval.STATUS_REJECTED,
                comments=comments,
            )
            booking.status = VenueBooking.STATUS_REJECTED
            booking.save()

        _notify_rejection(booking, comments)
        logger.info(f"Booking {booking.pk} rejected at stage {current_stage} by {approver.username}")
        return Response(VenueBookingSerializer(booking).data)


class RequestEquipmentRevisionView(APIView):
    """
    SecurityHead (or Admin) raises an equipment revision request.

    The booking stays PENDING at the SecurityHead stage — it is NOT rejected.
    A notification is sent to the requester asking them to update their
    equipment requirements.  After the requester edits the booking the
    SecurityHead can approve or reject normally.
    """
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        role = request.session.get("role")
        if role not in (Roles.ADMINISTRATION, Roles.SECURITY_HEAD, Roles.ADMIN):
            return Response({"error": "Only Administration, SecurityHead, or Admin can request an equipment revision."}, status=403)

        reason = request.data.get("reason", "").strip()
        if not reason:
            return Response({"error": "A reason is required for the equipment revision request."}, status=400)

        try:
            booking = VenueBooking.objects.select_related("venue", "requester").get(pk=pk)
        except VenueBooking.DoesNotExist:
            return Response({"error": "Booking not found."}, status=404)

        if booking.status != VenueBooking.STATUS_PENDING:
            return Response({"error": "Equipment revision can only be requested for pending bookings."}, status=400)

        # Confirm Administration/SecurityHead is the expected approver at the current stage
        expected_role = get_expected_approver(
            booking.requester_type,
            booking.approval_stage,
            is_outdoor=booking.venue.is_outdoor,
        )
        if role != Roles.ADMIN and expected_role not in (Roles.ADMINISTRATION, Roles.SECURITY_HEAD):
            return Response(
                {"error": "Equipment revision can only be requested at the Administration/SecurityHead approval stage."},
                status=400,
            )

        from users.models import User
        try:
            sh_user = User.objects.get(pk=request.session["user_id"])
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        revision = EquipmentRevisionRequest.objects.create(
            booking=booking,
            requested_by=sh_user,
            reason=reason,
        )

        _notify(
            booking.requester,
            "Equipment Requirements Need Revision",
            (
                f"Your booking '{booking.purpose}' at {booking.venue.name} requires updated equipment "
                f"requirements before it can be approved. Please update your booking. Reason: {reason}"
            ),
        )
        logger.info(f"Equipment revision requested for Booking {booking.pk} by {sh_user.username}")
        return Response(EquipmentRevisionRequestSerializer(revision).data, status=201)


class PendingApprovalsView(APIView):
    """Returns bookings waiting for the current user's role to approve."""
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        role = request.session.get("role")

        if role == Roles.ADMIN:
            bookings = VenueBooking.objects.filter(
                status=VenueBooking.STATUS_PENDING
            ).select_related("venue", "club", "requester").prefetch_related("approvals")
            return Response(VenueBookingSerializer(bookings, many=True).data)

        if role not in {
            Roles.FACULTY_ADVISOR,
            Roles.STUDENT_COUNCIL,
            Roles.STUDENT_WELFARE,
            Roles.ADMINISTRATION,
            Roles.SECURITY_HEAD,
        }:
            return Response([])

        bookings = VenueBooking.objects.filter(
            status=VenueBooking.STATUS_PENDING,
        ).select_related("venue", "club", "requester").prefetch_related("approvals")

        matching_booking_ids = []
        for booking in bookings:
            expected_role = get_expected_approver(
                booking.requester_type,
                booking.approval_stage,
                is_outdoor=booking.venue.is_outdoor,
            )
            if expected_role == role:
                matching_booking_ids.append(booking.id)

        bookings = bookings.filter(id__in=matching_booking_ids)
        if role == Roles.FACULTY_ADVISOR:
            bookings = bookings.filter(club__faculty_advisors__id=request.session["user_id"])
        return Response(VenueBookingSerializer(bookings, many=True).data)


class ApprovalHistoryView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        from .serializers import BookingApprovalSerializer
        approvals = BookingApproval.objects.filter(
            approver_id=request.session["user_id"]
        ).select_related("booking", "approver")
        return Response(BookingApprovalSerializer(approvals, many=True).data)


class ApprovedByMeBookingsView(APIView):
    """
    Returns bookings that the current user has approved at any stage.
    Includes bookings irrespective of their current booking status.
    """
    authentication_classes = []
    permission_classes = []

    _ALLOWED_ROLES = {
        Roles.FACULTY_ADVISOR,
        Roles.STUDENT_COUNCIL,
        Roles.STUDENT_WELFARE,
        Roles.ADMINISTRATION,
        Roles.SECURITY_HEAD,
    }

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        role = request.session.get("role")
        if role not in self._ALLOWED_ROLES:
            return Response({"error": "Permission denied."}, status=403)

        user_id = request.session["user_id"]
        bookings = (
            VenueBooking.objects
            .filter(
                approvals__approver_id=user_id,
                approvals__status=BookingApproval.STATUS_APPROVED,
            )
            .select_related("venue", "club", "proposal", "requester")
            .prefetch_related("approvals")
            .distinct()
            .order_by("-created_at")
        )

        return Response(VenueBookingSerializer(bookings, many=True).data)


# ── Analytics ─────────────────────────────────────────────────────────────────

_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

_STATUS_LABELS = {
    VenueBooking.STATUS_PENDING: "Pending",
    VenueBooking.STATUS_APPROVED: "Approved",
    VenueBooking.STATUS_REJECTED: "Rejected",
    VenueBooking.STATUS_CANCELLED: "Cancelled",
}

_REQUESTER_LABELS = {
    "club": "Club",
    "ncc": "NCC",
    "placement": "Placement",
    "student_welfare": "Student Welfare",
    "student_council": "Student Council",
    "administration": "Administration",
    "security_head": "Security Head",
}

_EVENT_LABELS = {
    VenueBooking.EVENT_PRACTICE: "Practice",
    VenueBooking.EVENT_GBM: "GBM",
    VenueBooking.EVENT_EVENT: "Event",
    VenueBooking.EVENT_PUBLICITY: "Publicity",
}


class AnalyticsView(APIView):
    """
    Comprehensive analytics endpoint.
    Access: Admin, StudentWelfare, or any role with analytics.read permission.

    Query params (all optional):
      start_date  — ISO date (YYYY-MM-DD), defaults to Jan 1 of current year
      end_date    — ISO date (YYYY-MM-DD), defaults to today
    """
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        role = request.session.get("role")
        permissions = request.session.get("permissions", [])
        is_admin = role == Roles.ADMIN
        is_sw = role == Roles.STUDENT_WELFARE
        has_analytics = any(
            p.get("subject") == "analytics" and p.get("action") == "read"
            for p in permissions
        )

        if not is_admin and not is_sw and not has_analytics:
            return Response({"error": "Permission denied."}, status=403)

        today = date.today()
        start_str = request.query_params.get("start_date")
        end_str = request.query_params.get("end_date")

        try:
            start_date = date.fromisoformat(start_str) if start_str else date(today.year, 1, 1)
            end_date = date.fromisoformat(end_str) if end_str else today
        except ValueError:
            return Response({"error": "Invalid date format. Use YYYY-MM-DD."}, status=400)

        if start_date > end_date:
            return Response({"error": "start_date must be before end_date."}, status=400)

        qs = VenueBooking.objects.filter(date__gte=start_date, date__lte=end_date)
        total = qs.count()

        # ── 1. By status ──────────────────────────────────────────────────────
        status_raw = qs.values("status").annotate(count=Count("id"))
        status_map = {s["status"]: s["count"] for s in status_raw}
        by_status = [
            {"status": label, "status_code": code, "count": status_map.get(code, 0)}
            for code, label in _STATUS_LABELS.items()
        ]

        # ── 2. Monthly trend ──────────────────────────────────────────────────
        monthly = (
            qs.annotate(month=TruncMonth("date"))
            .values("month")
            .annotate(
                total=Count("id"),
                approved=Count("id", filter=Q(status=VenueBooking.STATUS_APPROVED)),
                rejected=Count("id", filter=Q(status=VenueBooking.STATUS_REJECTED)),
                pending=Count("id", filter=Q(status=VenueBooking.STATUS_PENDING)),
            )
            .order_by("month")
        )
        by_month = [
            {
                "year": m["month"].year,
                "month": m["month"].month,
                "month_label": f"{_MONTH_NAMES[m['month'].month - 1]} {m['month'].year}",
                "total": m["total"],
                "approved": m["approved"],
                "rejected": m["rejected"],
                "pending": m["pending"],
            }
            for m in monthly
        ]

        # ── 3. By venue ───────────────────────────────────────────────────────
        by_venue = list(
            qs.values(venue_name=F("venue__name"))
            .annotate(
                total=Count("id"),
                approved=Count("id", filter=Q(status=VenueBooking.STATUS_APPROVED)),
                rejected=Count("id", filter=Q(status=VenueBooking.STATUS_REJECTED)),
                pending=Count("id", filter=Q(status=VenueBooking.STATUS_PENDING)),
            )
            .order_by("-total")[:10]
        )

        # ── 4. By requester type ──────────────────────────────────────────────
        rt_raw = qs.values("requester_type").annotate(count=Count("id")).order_by("-count")
        by_requester_type = [
            {
                "requester_type": r["requester_type"],
                "label": _REQUESTER_LABELS.get(r["requester_type"], r["requester_type"]),
                "count": r["count"],
            }
            for r in rt_raw
        ]

        # ── 5. By event type ──────────────────────────────────────────────────
        et_raw = qs.values("event_type").annotate(count=Count("id")).order_by("event_type")
        by_event_type = [
            {
                "event_type": e["event_type"],
                "label": _EVENT_LABELS.get(e["event_type"], str(e["event_type"])),
                "count": e["count"],
            }
            for e in et_raw
        ]

        # ── 6. Top clubs ──────────────────────────────────────────────────────
        top_clubs = list(
            qs.filter(club__isnull=False)
            .values(club_name=F("club__name"))
            .annotate(
                total=Count("id"),
                approved=Count("id", filter=Q(status=VenueBooking.STATUS_APPROVED)),
                rejected=Count("id", filter=Q(status=VenueBooking.STATUS_REJECTED)),
            )
            .order_by("-total")[:10]
        )

        # ── 7. Attendee stats ─────────────────────────────────────────────────
        att = qs.aggregate(
            total_attendees=Sum("attendees"),
            avg_attendees=Avg("attendees"),
            max_attendees=Max("attendees"),
        )
        attendee_stats = {
            "total": att["total_attendees"] or 0,
            "avg": round(float(att["avg_attendees"] or 0), 1),
            "max": att["max_attendees"] or 0,
        }

        # ── 8. Equipment totals (approved bookings only) ──────────────────────
        eq = qs.filter(status=VenueBooking.STATUS_APPROVED).aggregate(
            banners=Sum("banners_required"),
            posters=Sum("posters_required"),
            display_boards=Sum("display_boards_required"),
            information_desk=Sum("information_desk_required"),
            audio_visual=Sum("audio_visual_required"),
        )
        equipment_totals = {k: (v or 0) for k, v in eq.items()}

        # ── 9. Approval turnaround (days from booking created to final approval) ─
        turnaround_days = []
        seen_bookings = set()
        for a in (
            BookingApproval.objects.filter(
                booking__in=qs,
                status=1,
                approval_date__isnull=False,
            )
            .select_related("booking")
            .order_by("booking_id", "-stage")
        ):
            if a.booking_id not in seen_bookings:
                seen_bookings.add(a.booking_id)
                if a.booking.created_at and a.approval_date:
                    delta = (a.approval_date.date() - a.booking.created_at.date()).days
                    turnaround_days.append(max(delta, 0))

        if turnaround_days:
            approval_turnaround = {
                "avg_days": round(sum(turnaround_days) / len(turnaround_days), 1),
                "min_days": min(turnaround_days),
                "max_days": max(turnaround_days),
            }
        else:
            approval_turnaround = {"avg_days": 0, "min_days": 0, "max_days": 0}

        # ── 10. Equipment revision counts ─────────────────────────────────────
        revision_count = EquipmentRevisionRequest.objects.filter(
            booking__in=qs
        ).count()

        return Response({
            "date_range": {"start": str(start_date), "end": str(end_date)},
            "total_bookings": total,
            "by_status": by_status,
            "by_month": by_month,
            "by_venue": by_venue,
            "by_requester_type": by_requester_type,
            "by_event_type": by_event_type,
            "top_clubs": top_clubs,
            "attendee_stats": attendee_stats,
            "equipment_totals": equipment_totals,
            "approval_turnaround": approval_turnaround,
            "equipment_revision_count": revision_count,
        })


# ── Schedule View ──────────────────────────────────────────────────────────────

class BookingScheduleView(APIView):
    """
    Returns all bookings that fall on a given day or within the next week.

    Access: Administration, SecurityHead, StudentWelfare, Admin only.

    Query params:
      date  — ISO date (YYYY-MM-DD), defaults to today
      mode  — "day" (default) or "week" (next 7 days from date)
    """
    authentication_classes = []
    permission_classes = []

    _ALLOWED_ROLES = (Roles.ADMINISTRATION, Roles.SECURITY_HEAD, Roles.STUDENT_WELFARE, Roles.ADMIN)

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)

        role = request.session.get("role")
        if role not in self._ALLOWED_ROLES:
            return Response({"error": "Permission denied."}, status=403)

        # -- Parse date param --
        date_param = request.query_params.get("date")
        if date_param:
            try:
                from datetime import datetime
                start_date = datetime.strptime(date_param, "%Y-%m-%d").date()
            except ValueError:
                return Response({"error": "Invalid date format. Use YYYY-MM-DD."}, status=400)
        else:
            start_date = date.today()

        # -- Parse mode param --
        mode = request.query_params.get("mode", "day")
        if mode not in ("day", "week"):
            return Response({"error": "Invalid mode. Use 'day' or 'week'."}, status=400)

        end_date = start_date if mode == "day" else start_date + timedelta(days=6)

        # A booking overlaps [start_date, end_date] when:
        #   booking.date <= end_date  AND  booking.end_date >= start_date
        bookings = (
            VenueBooking.objects
            .filter(date__lte=end_date, end_date__gte=start_date)
            .select_related("venue", "club", "proposal", "requester")
            .prefetch_related("approvals")
            .order_by("date", "start_time")
        )

        return Response({
            "mode": mode,
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "count": bookings.count(),
            "bookings": VenueBookingSerializer(bookings, many=True).data,
        })
