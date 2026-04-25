from django.db import models


class Venue(models.Model):
    name = models.CharField(max_length=255, unique=True)
    address = models.CharField(max_length=500, blank=True)
    description = models.TextField(blank=True)
    capacity = models.PositiveIntegerField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    image = models.ImageField(upload_to="venues/", null=True, blank=True)
    is_outdoor = models.BooleanField(default=False)
    # When True, skip clash detection (multiple groups can use the space simultaneously)
    allow_multiple_bookings = models.BooleanField(default=False)
    # Max number of concurrent (overlapping) bookings allowed at this venue.
    # null  → unlimited (only meaningful when allow_multiple_bookings=True)
    # 1     → exclusive single booking (the default / allow_multiple_bookings=False behaviour)
    # N > 1 → up to N overlapping bookings permitted simultaneously
    max_concurrent_bookings = models.PositiveIntegerField(null=True, blank=True)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ["name"]


class BlockedPeriod(models.Model):
    name = models.CharField(max_length=255)  # e.g. "Revels 2025"
    start_date = models.DateField()
    end_date = models.DateField()

    def __str__(self):
        return f"{self.name} ({self.start_date} – {self.end_date})"

    class Meta:
        ordering = ["start_date"]


class VenueBlockedPeriod(models.Model):
    venue = models.ForeignKey(Venue, on_delete=models.CASCADE, related_name="blocked_periods")
    name = models.CharField(max_length=255)
    start_date = models.DateField()
    end_date = models.DateField()

    def __str__(self):
        return f"{self.venue.name}: {self.name} ({self.start_date} – {self.end_date})"

    class Meta:
        ordering = ["start_date", "venue__name"]
        indexes = [
            models.Index(fields=["venue", "start_date", "end_date"]),
        ]
