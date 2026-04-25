"""
Shared test helpers for all VenueNest app tests.

Usage:
    from tests_common import SWVistaTestCase, make_role, make_user, make_venue, make_club, make_proposal
"""
import json
import datetime

from django.test import TestCase

from users.models import (
    User, Role, Permission,
    ClubMemberProfile, FacultyAdvisorProfile, StudentCouncilProfile,
    StudentWelfareProfile, AdministrationProfile, SecurityHeadProfile, NCCProfile, PlacementProfile,
)
from venues.models import Venue, BlockedPeriod
from clubs.models import Club
from proposals.models import Proposal


# ── Object factories ──────────────────────────────────────────────────────────

def make_role(name):
    role, _ = Role.objects.get_or_create(name=name)
    return role


def make_user(username, role_name, password="testpass123", email=None):
    role = make_role(role_name)
    user = User.objects.create_user(
        username=username,
        password=password,
        role=role,
        email=email or f"{username}@test.mit.edu",
        name=username.replace("_", " ").title(),
    )
    return user


def make_club_member(username, club=None, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.CLUB_MEMBER, password)
    ClubMemberProfile.objects.create(user=user, club=club)
    if club:
        from clubs.models import ClubMember
        ClubMember.objects.create(club=club, user=user)
    return user


def make_faculty_advisor(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.FACULTY_ADVISOR, password)
    FacultyAdvisorProfile.objects.create(user=user)
    return user


def make_student_council(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.STUDENT_COUNCIL, password)
    StudentCouncilProfile.objects.create(user=user)
    return user


def make_student_welfare(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.STUDENT_WELFARE, password)
    StudentWelfareProfile.objects.create(user=user)
    return user


def make_administration(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.ADMINISTRATION, password)
    AdministrationProfile.objects.create(user=user)
    return user


def make_security_head(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.SECURITY_HEAD, password)
    SecurityHeadProfile.objects.create(user=user)
    return user


def make_ncc_user(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.NCC, password)
    NCCProfile.objects.create(user=user)
    return user


def make_placement_user(username, password="testpass123"):
    from users.constants import Roles
    user = make_user(username, Roles.PLACEMENT, password)
    PlacementProfile.objects.create(user=user)
    return user


def make_venue(name="Test Venue", capacity=100, allow_multiple=False, max_concurrent=None, is_outdoor=False):
    return Venue.objects.create(
        name=name,
        capacity=capacity,
        is_outdoor=is_outdoor,
        allow_multiple_bookings=allow_multiple,
        max_concurrent_bookings=max_concurrent,
        address="Test Address",
    )


def make_club(name="Test Club", banned=False):
    club = Club.objects.create(name=name, is_banned=banned)
    return club


def make_proposal(user, status=Proposal.STATUS_PENDING):
    return Proposal.objects.create(
        user=user,
        name="Test Proposal",
        description="Test proposal description",
        requested_date=datetime.datetime(2026, 8, 1, 10, 0),
        duration_in_minutes=120,
        attendees=50,
        status=status,
    )


def make_permission(subject, action):
    perm, _ = Permission.objects.get_or_create(
        subject=subject,
        action=action,
        defaults={"name": f"{subject}.{action}"},
    )
    return perm


# ── Base test case ─────────────────────────────────────────────────────────────

class SWVistaTestCase(TestCase):
    """
    Base testcase with session helpers and JSON request wrappers.
    CSRF enforcement is off (Django default for TestClient).
    """

    def login_as(self, user):
        """Inject a validated session for the given user."""
        session = self.client.session
        session["user_id"] = user.pk
        session["username"] = user.username
        session["role"] = user.role_name
        session["permissions"] = user.get_permissions_list()
        session.save()

    def logout(self):
        session = self.client.session
        session.flush()

    # ── HTTP helpers ──────────────────────────────────────────────────────────

    def api_get(self, url, params=None):
        return self.client.get(url, params or {})

    def api_post(self, url, data=None):
        return self.client.post(
            url,
            data=json.dumps(data or {}),
            content_type="application/json",
        )

    def api_put(self, url, data=None):
        return self.client.put(
            url,
            data=json.dumps(data or {}),
            content_type="application/json",
        )

    def api_delete(self, url):
        return self.client.delete(url)

    # ── Date / Time shortcuts ─────────────────────────────────────────────────

    def future_date(self, days=30):
        return (datetime.date.today() + datetime.timedelta(days=days)).isoformat()

    def future_date_obj(self, days=30):
        return datetime.date.today() + datetime.timedelta(days=days)

