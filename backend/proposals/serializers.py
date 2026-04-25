from rest_framework import serializers
from .models import Proposal


class ProposalSerializer(serializers.ModelSerializer):
    user_username = serializers.CharField(source="user.username", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    user_club_name = serializers.SerializerMethodField()
    attachment_url = serializers.SerializerMethodField()

    def get_user_club_name(self, obj):
        try:
            return obj.user.club_member_profile.club.name
        except AttributeError:
            return None

    def get_attachment_url(self, obj):
        if not obj.attachment:
            return None
        return obj.attachment.url

    def validate_attachment(self, value):
        if not value:
            return value

        content_type = getattr(value, "content_type", None)
        if content_type and content_type != "application/pdf":
            raise serializers.ValidationError("Only PDF files are allowed.")

        return value

    class Meta:
        model = Proposal
        fields = [
            "id", "user", "user_username", "user_club_name", "name", "description",
            "requested_date", "duration_in_minutes", "attendees",
            "attachment", "attachment_url",
            "status", "status_display", "rejection_reason",
            "created_at", "updated_at",
        ]
        read_only_fields = ["user", "status", "rejection_reason", "created_at", "updated_at"]
