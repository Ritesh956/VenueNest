from rest_framework import serializers
from .models import Venue, BlockedPeriod, VenueBlockedPeriod


class VenueSerializer(serializers.ModelSerializer):
    image = serializers.ImageField(required=False, allow_null=True, use_url=True)

    class Meta:
        model = Venue
        fields = [
            "id", "name", "address", "description", "capacity",
            "latitude", "longitude", "image",
            "is_outdoor", "allow_multiple_bookings", "max_concurrent_bookings",
        ]


class BlockedPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlockedPeriod
        fields = ["id", "name", "start_date", "end_date"]


class VenueBlockedPeriodSerializer(serializers.ModelSerializer):
    venue_name = serializers.CharField(source="venue.name", read_only=True)

    class Meta:
        model = VenueBlockedPeriod
        fields = ["id", "venue", "venue_name", "name", "start_date", "end_date"]

    def validate(self, attrs):
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))

        if start_date and end_date and start_date > end_date:
            raise serializers.ValidationError({"end_date": "End date must be on or after start date."})

        return attrs
