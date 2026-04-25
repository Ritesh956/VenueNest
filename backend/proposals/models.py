from django.db import models
from django.core.validators import FileExtensionValidator


def proposal_attachment_upload_path(instance, filename):
    return f"proposals/{instance.user_id}/{filename}"


class Proposal(models.Model):
    STATUS_PENDING = 0
    STATUS_APPROVED = 1
    STATUS_REJECTED = 2

    STATUS_CHOICES = [
        (STATUS_PENDING, "Pending"),
        (STATUS_APPROVED, "Approved"),
        (STATUS_REJECTED, "Rejected"),
    ]

    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="proposals",
    )
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    requested_date = models.DateTimeField()
    duration_in_minutes = models.PositiveIntegerField()
    attendees = models.PositiveIntegerField(default=0)
    attachment = models.FileField(
        upload_to=proposal_attachment_upload_path,
        blank=True,
        null=True,
        validators=[FileExtensionValidator(allowed_extensions=["pdf"])],
    )
    status = models.SmallIntegerField(choices=STATUS_CHOICES, default=STATUS_PENDING)
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ["-created_at"]
