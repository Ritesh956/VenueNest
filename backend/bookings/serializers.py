from rest_framework import serializers
from .models import VenueBooking, BookingApproval, EquipmentRevisionRequest
from .workflows import get_workflow

_EQUIPMENT_FIELDS = [
    "banners_required",
    "posters_required",
    "display_boards_required",
    "information_desk_required",
    "audio_visual_required",
    "other_equipment",
]


class BookingApprovalSerializer(serializers.ModelSerializer):
    approver_username = serializers.CharField(source="approver.username", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = BookingApproval
        fields = [
            "id", "booking", "approver", "approver_username",
            "stage", "status", "status_display", "comments", "approval_date",
        ]


class EquipmentRevisionRequestSerializer(serializers.ModelSerializer):
    requested_by_username = serializers.CharField(source="requested_by.username", read_only=True)

    class Meta:
        model = EquipmentRevisionRequest
        fields = ["id", "booking", "requested_by", "requested_by_username", "reason", "created_at"]


class VenueBookingSerializer(serializers.ModelSerializer):
    requester_username = serializers.CharField(source="requester.username", read_only=True)
    venue_name = serializers.CharField(source="venue.name", read_only=True)
    club_name = serializers.CharField(source="club.name", read_only=True)
    proposal_name = serializers.CharField(source="proposal.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    event_type_display = serializers.CharField(source="get_event_type_display", read_only=True)
    approvals = BookingApprovalSerializer(many=True, read_only=True)
    equipment_revisions = EquipmentRevisionRequestSerializer(many=True, read_only=True)
    workflow = serializers.SerializerMethodField()

    class Meta:
        model = VenueBooking
        fields = [
            "id", "requester", "requester_username", "requester_type",
            "venue", "venue_name", "club", "club_name",
            "proposal", "proposal_name",
            "event_type", "event_type_display",
            "purpose", "description",
            "approval_stage", "status", "status_display",
            "date", "end_date", "start_time", "end_time",
            "attendees", "priority",
        ] + _EQUIPMENT_FIELDS + [
            "created_at", "updated_at",
            "approvals", "equipment_revisions", "workflow",
        ]
        read_only_fields = [
            "requester", "requester_type", "approval_stage", "status",
            "priority", "created_at", "updated_at",
        ]

    def get_workflow(self, obj):
        return get_workflow(obj.requester_type, is_outdoor=obj.venue.is_outdoor)


class VenueBookingCreateSerializer(serializers.Serializer):
    venue = serializers.IntegerField()
    club = serializers.IntegerField(required=False, allow_null=True)
    proposal = serializers.IntegerField(required=False, allow_null=True)
    event_type = serializers.ChoiceField(choices=VenueBooking.EVENT_TYPE_CHOICES)
    purpose = serializers.CharField(max_length=500)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    date = serializers.DateField()
    end_date = serializers.DateField()
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()
    attendees = serializers.IntegerField(min_value=0, default=0)
    # Equipment requirements — all optional, default to 0 / ""
    banners_required = serializers.IntegerField(min_value=0, default=0)
    posters_required = serializers.IntegerField(min_value=0, default=0)
    display_boards_required = serializers.IntegerField(min_value=0, default=0)
    information_desk_required = serializers.IntegerField(min_value=0, default=0)
    audio_visual_required = serializers.IntegerField(min_value=0, default=0)
    other_equipment = serializers.CharField(required=False, allow_blank=True, default="")


class VenueBookingUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = VenueBooking
        fields = [
            "venue", "purpose", "description",
            "date", "end_date", "start_time", "end_time",
            "attendees", "event_type", "proposal",
        ] + _EQUIPMENT_FIELDS


class BookingVenueChangeSerializer(serializers.Serializer):
    venue = serializers.IntegerField()
    reason = serializers.CharField(max_length=1000)
