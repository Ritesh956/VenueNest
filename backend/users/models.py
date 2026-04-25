from django.contrib.auth.models import AbstractUser
from django.db import models


class Permission(models.Model):
    action = models.CharField(max_length=50)      # e.g. "create"
    subject = models.CharField(max_length=50)     # e.g. "booking"
    name = models.CharField(max_length=100, unique=True)  # e.g. "booking.create"
    description = models.TextField(blank=True)

    def save(self, *args, **kwargs):
        if not self.name:
            self.name = f"{self.subject}.{self.action}"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ["subject", "action"]


class Role(models.Model):
    name = models.CharField(max_length=50, unique=True)
    permissions = models.ManyToManyField(Permission, blank=True, related_name="roles")
    description = models.TextField(blank=True)

    def __str__(self):
        return self.name

    class Meta:
        ordering = ["name"]


class User(AbstractUser):
    name = models.CharField(max_length=150, blank=True)
    registration_id = models.CharField(max_length=50, null=True, blank=True, unique=True)
    profile_image = models.ImageField(upload_to="users/profile-pictures/", null=True, blank=True)
    role = models.ForeignKey(
        Role,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
    )

    def __str__(self):
        return self.username

    @property
    def role_name(self):
        return self.role.name if self.role else None

    def get_permissions_list(self):
        if not self.role:
            return []
        return list(
            self.role.permissions.values("subject", "action")
        )

    class Meta:
        ordering = ["username"]


# ── Per-role profile models ──────────────────────────────────────────────────

class ClubMemberProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="club_member_profile")
    learner_id = models.CharField(max_length=50, blank=True)
    reg_number = models.CharField(max_length=50, blank=True)
    post = models.CharField(max_length=100, blank=True)
    club = models.ForeignKey(
        "clubs.Club",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="member_profiles",
    )

    def __str__(self):
        return f"ClubMemberProfile({self.user.username})"


class FacultyAdvisorProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="faculty_advisor_profile")
    designation = models.CharField(max_length=100, blank=True)
    department = models.CharField(max_length=100, blank=True)
    emp_id = models.CharField(max_length=50, blank=True)

    def __str__(self):
        return f"FacultyAdvisorProfile({self.user.username})"


class StudentCouncilProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_council_profile")
    designation = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"StudentCouncilProfile({self.user.username})"


class StudentWelfareProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_welfare_profile")
    designation = models.CharField(max_length=100, blank=True)
    emp_id = models.CharField(max_length=50, blank=True)

    def __str__(self):
        return f"StudentWelfareProfile({self.user.username})"


class AdministrationProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="administration_profile")
    designation = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"AdministrationProfile({self.user.username})"


class SecurityHeadProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="security_head_profile")
    designation = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"SecurityHeadProfile({self.user.username})"


class NCCProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="ncc_profile")
    designation = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"NCCProfile({self.user.username})"


class PlacementProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="placement_profile")
    designation = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return f"PlacementProfile({self.user.username})"
