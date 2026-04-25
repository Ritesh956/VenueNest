from rest_framework import serializers
from .models import Club, ClubMember


class ClubSerializer(serializers.ModelSerializer):
    faculty_advisors = serializers.SerializerMethodField()
    faculty_advisor_ids = serializers.ListField(
        child=serializers.IntegerField(), write_only=True, required=False
    )
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = Club
        fields = [
            "id", "name", "description", "image",
            "faculty_advisors", "faculty_advisor_ids",
            "is_banned", "ban_reason", "banned_at",
            "created_at", "member_count",
        ]
        read_only_fields = ["is_banned", "ban_reason", "banned_at", "created_at"]

    def get_faculty_advisors(self, obj):
        return [
            {"id": u.id, "name": u.name, "username": u.username}
            for u in obj.faculty_advisors.all()
        ]

    def get_member_count(self, obj):
        return obj.memberships.count()

    def _set_faculty_advisors(self, club, fa_ids):
        from users.models import User
        users = User.objects.filter(pk__in=fa_ids)
        club.faculty_advisors.set(users)

    def create(self, validated_data):
        fa_ids = validated_data.pop("faculty_advisor_ids", None)
        club = Club.objects.create(**validated_data)
        if fa_ids is not None:
            self._set_faculty_advisors(club, fa_ids)
        return club

    def update(self, instance, validated_data):
        fa_ids = validated_data.pop("faculty_advisor_ids", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if fa_ids is not None:
            self._set_faculty_advisors(instance, fa_ids)
        return instance


class ClubMemberSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    name = serializers.CharField(source="user.name", read_only=True)

    class Meta:
        model = ClubMember
        fields = ["id", "club", "user", "username", "name"]
