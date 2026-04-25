from django.db import models


class VenueBooking(models.Model):
    # Requester type determines the approval workflow
    TYPE_CLUB = "club"
    TYPE_NCC = "ncc"
    TYPE_PLACEMENT = "placement"
    TYPE_STUDENT_WELFARE = "student_welfare"
    TYPE_STUDENT_COUNCIL = "student_council"
    TYPE_ADMINISTRATION = "administration"
    TYPE_SECURITY_HEAD = "security_head"

    REQUESTER_TYPE_CHOICES = [
        (TYPE_CLUB, "Club"),
        (TYPE_NCC, "NCC"),
        (TYPE_PLACEMENT, "Placement"),
        (TYPE_STUDENT_WELFARE, "Student Welfare"),
        (TYPE_STUDENT_COUNCIL, "Student Council"),
        (TYPE_ADMINISTRATION, "Administration"),
        (TYPE_SECURITY_HEAD, "Security Head"),
    ]

    EVENT_PRACTICE = 0
    EVENT_GBM = 1
    EVENT_EVENT = 2
    EVENT_PUBLICITY = 3

    EVENT_TYPE_CHOICES = [
        (EVENT_PRACTICE, "Practice"),
        (EVENT_GBM, "GBM"),
        (EVENT_EVENT, "Event"),
        (EVENT_PUBLICITY, "Publicity"),
    ]

    STATUS_PENDING = 0
    STATUS_APPROVED = 1
    STATUS_REJECTED = 2
    STATUS_CANCELLED = 3

    STATUS_CHOICES = [
        (STATUS_PENDING, "Pending"),
        (STATUS_APPROVED, "Approved"),
        (STATUS_REJECTED, "Rejected"),
        (STATUS_CANCELLED, "Cancelled"),
    ]

    # Priority for conflict resolution (lower = higher priority)
    PRIORITY_CLUB = 1
    PRIORITY_NCC = 2
    PRIORITY_PLACEMENT = 3

    requester = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    requester_type = models.CharField(max_length=20, choices=REQUESTER_TYPE_CHOICES)
    venue = models.ForeignKey(
        "venues.Venue",
        on_delete=models.CASCADE,
        related_name="bookings",
    )
    club = models.ForeignKey(
        "clubs.Club",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    proposal = models.ForeignKey(
        "proposals.Proposal",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bookings",
    )
    event_type = models.SmallIntegerField(choices=EVENT_TYPE_CHOICES, default=EVENT_PRACTICE)
    purpose = models.CharField(max_length=500)
    description = models.TextField(blank=True)
    approval_stage = models.SmallIntegerField(default=0)  # index into the workflow list
    status = models.SmallIntegerField(choices=STATUS_CHOICES, default=STATUS_PENDING)

    # Date/time
    date = models.DateField()
    end_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()

    attendees = models.PositiveIntegerField(default=0)
    priority = models.SmallIntegerField(default=PRIORITY_CLUB)

    # Equipment requirements (reviewed by SecurityHead)
    banners_required = models.PositiveIntegerField(default=0)
    posters_required = models.PositiveIntegerField(default=0)
    display_boards_required = models.PositiveIntegerField(default=0)
    information_desk_required = models.PositiveIntegerField(default=0)
    audio_visual_required = models.PositiveIntegerField(default=0)
    other_equipment = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.purpose} — {self.venue} [{self.get_status_display()}]"

    class Meta:
        ordering = ["-created_at"]


class BookingApproval(models.Model):
    STATUS_PENDING = 0
    STATUS_APPROVED = 1
    STATUS_REJECTED = 2

    STATUS_CHOICES = [
        (STATUS_PENDING, "Pending"),
        (STATUS_APPROVED, "Approved"),
        (STATUS_REJECTED, "Rejected"),
    ]

    booking = models.ForeignKey(
        VenueBooking,
        on_delete=models.CASCADE,
        related_name="approvals",
    )
    approver = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approval_actions",
    )
    stage = models.SmallIntegerField()
    status = models.SmallIntegerField(choices=STATUS_CHOICES, default=STATUS_PENDING)
    comments = models.TextField(blank=True)
    approval_date = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("booking", "stage")
        ordering = ["stage"]

    def __str__(self):
        return f"Booking#{self.booking_id} Stage{self.stage} — {self.get_status_display()}"


class EquipmentRevisionRequest(models.Model):
    """
    Raised by SecurityHead when equipment requirements cannot be met.
    The booking stays PENDING at the SecurityHead stage; the requester
    updates the requirements and the SecurityHead reviews again.
    """
    booking = models.ForeignKey(
        VenueBooking,
        on_delete=models.CASCADE,
        related_name="equipment_revisions",
    )
    requested_by = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="equipment_revision_requests",
    )
    reason = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"EquipmentRevision for Booking#{self.booking_id} — {self.created_at:%Y-%m-%d}"
