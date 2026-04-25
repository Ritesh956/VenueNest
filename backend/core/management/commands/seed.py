"""
python manage.py seed

Populates the database with a complete working dataset:
    - All 9 roles + common permissions
        - Sample users for every role plus multiple club members
        - 5 venues (mix of indoor/outdoor, one allow_multiple)
        - 3 clubs (one banned)
        - Global blocked periods and venue-specific blocked periods
        - 3 proposals (pending, approved, rejected)
        - Sample bookings covering pending, approved, rejected, cancelled, and auto-approved flows
        - Booking approvals, equipment revision requests, notifications, and important dashboard messages

Safe to run multiple times - uses get_or_create throughout.
Print summary at end.
"""
import datetime

from django.core.management.base import BaseCommand
from django.utils import timezone

from users.models import User, Role, Permission
from users.constants import Roles
from venues.models import Venue, BlockedPeriod, VenueBlockedPeriod
from clubs.models import Club, ClubMember
from proposals.models import Proposal
from bookings.models import VenueBooking, BookingApproval, EquipmentRevisionRequest
from notifications.models import Notification, ImportantDashboardMessage
from notifications.utils import create_notification


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────

def h(msg):
    return msg


def ok(msg):
    return f"  [+]  {msg}"


def skip(msg):
    return f"  [-]  {msg} (already exists)"


class Command(BaseCommand):
    help = "Seed the database with sample data for every feature of VenueNest."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete all existing data before seeding (destructive!).",
        )

    def handle(self, *args, **options):
        if options["reset"]:
            self.stdout.write(self.style.WARNING("Resetting data..."))
            Notification.objects.all().delete()
            ImportantDashboardMessage.objects.all().delete()
            EquipmentRevisionRequest.objects.all().delete()
            BookingApproval.objects.all().delete()
            VenueBooking.objects.all().delete()
            Proposal.objects.all().delete()
            VenueBlockedPeriod.objects.all().delete()
            BlockedPeriod.objects.all().delete()
            ClubMember.objects.all().delete()
            Club.objects.all().delete()
            Venue.objects.all().delete()
            # keep roles/permissions/users intact unless full reset
            self.stdout.write(self.style.WARNING("  Booking / venue / club / proposal data cleared."))

        self.stdout.write(h("\n-- Roles -----------------------------------------------"))
        roles = self._seed_roles()

        self.stdout.write(h("\n-- Permissions -----------------------------------------"))
        self._seed_permissions(roles)

        self.stdout.write(h("\n-- Users -----------------------------------------------"))
        users = self._seed_users(roles)

        self.stdout.write(h("\n-- Venues ----------------------------------------------"))
        venues = self._seed_venues()

        self.stdout.write(h("\n-- Clubs -----------------------------------------------"))
        clubs = self._seed_clubs(users)

        self.stdout.write(h("\n-- Blocked periods -------------------------------------"))
        self._seed_blocked_periods()

        self.stdout.write(h("\n-- Venue blocked periods -------------------------------"))
        self._seed_venue_blocked_periods(venues)

        self.stdout.write(h("\n-- Proposals -------------------------------------------"))
        proposals = self._seed_proposals(users)

        self.stdout.write(h("\n-- Bookings --------------------------------------------"))
        bookings = self._seed_bookings(users, venues, clubs, proposals)

        self.stdout.write(h("\n-- Notifications ---------------------------------------"))
        self._seed_notifications(users, bookings)

        self.stdout.write(h("\n-- Important messages ----------------------------------"))
        self._seed_important_messages(users)

        self.stdout.write(h("\n-- Equipment revisions ---------------------------------"))
        self._seed_equipment_revision_requests(users, bookings)

        self.stdout.write(self.style.SUCCESS("\n\nSeeding complete.\n"))
        self._print_credentials(users)

    # ─────────────────────────────────────────────────────────────────────────
    # Roles
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_roles(self):
        role_names = [
            Roles.ADMIN,
            Roles.CLUB_MEMBER,
            Roles.NCC,
            Roles.PLACEMENT,
            Roles.FACULTY_ADVISOR,
            Roles.STUDENT_COUNCIL,
            Roles.STUDENT_WELFARE,
            Roles.ADMINISTRATION,
            Roles.SECURITY_HEAD,
        ]

        roles = {}
        for name in role_names:
            role, created = Role.objects.get_or_create(name=name)
            msg = ok(name) if created else skip(name)
            self.stdout.write(msg)
            roles[name] = role

        return roles

    # ─────────────────────────────────────────────────────────────────────────
    # Permissions
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_permissions(self, roles):
        perms_spec = [
            # (subject, action, roles_to_assign)
            ("booking",   "create",   [Roles.CLUB_MEMBER, Roles.NCC, Roles.PLACEMENT, Roles.STUDENT_WELFARE, Roles.STUDENT_COUNCIL]),
            ("booking",   "read",     [Roles.CLUB_MEMBER, Roles.NCC, Roles.PLACEMENT, Roles.FACULTY_ADVISOR, Roles.STUDENT_COUNCIL, Roles.STUDENT_WELFARE, Roles.ADMINISTRATION, Roles.SECURITY_HEAD]),
            ("booking",   "cancel",   [Roles.STUDENT_WELFARE, Roles.ADMINISTRATION, Roles.SECURITY_HEAD]),
            ("venue",     "manage",   [Roles.ADMINISTRATION, Roles.SECURITY_HEAD, Roles.STUDENT_WELFARE]),
            ("club",      "manage",   [Roles.STUDENT_COUNCIL, Roles.STUDENT_WELFARE]),
            ("club",      "ban",      [Roles.STUDENT_WELFARE]),
            ("proposal",  "approve",  [Roles.STUDENT_WELFARE]),
            ("analytics", "read",     [Roles.STUDENT_WELFARE, Roles.STUDENT_COUNCIL, Roles.ADMINISTRATION, Roles.SECURITY_HEAD]),
            ("user",      "manage",   []),  # Admin only (bypasses checks entirely)
        ]

        for subject, action, assign_to in perms_spec:
            name = f"{subject}.{action}"
            perm, created = Permission.objects.get_or_create(
                subject=subject, action=action,
                defaults={"name": name},
            )
            if created:
                self.stdout.write(ok(name))
            else:
                self.stdout.write(skip(name))

            for role_name in assign_to:
                role = roles.get(role_name)
                if role and perm not in role.permissions.all():
                    role.permissions.add(perm)

    # ─────────────────────────────────────────────────────────────────────────
    # Users
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_users(self, roles):
        DEFAULT_PASSWORD = "VenueNest@2026"

        user_specs = [
            # (username, display_name, role_name, email, extra_profile_fields)
            ("admin",           "System Admin",      Roles.ADMIN,           "admin@venuenest.mit.edu",  {}),
            ("club_member",     "Arjun Sharma",      Roles.CLUB_MEMBER,     "arjun@students.mit.edu",   {"learner_id": "L210101", "reg_number": "210101001", "post": "Treasurer", "club_seed_name": "IEEE MIT Manipal"}),
            ("rotaract_member", "Nidhi Verma",       Roles.CLUB_MEMBER,     "nidhi@students.mit.edu",   {"learner_id": "L210102", "reg_number": "210101002", "post": "Secretary", "club_seed_name": "Rotaract Club"}),
            ("phoenix_member",  "Kabir Khan",        Roles.CLUB_MEMBER,     "kabir@students.mit.edu",   {"learner_id": "L210103", "reg_number": "210101003", "post": "Coordinator", "club_seed_name": "Phoenix - The Cultural Club"}),
            ("ncc_cadet",       "Priya Nair",        Roles.NCC,             "ncc@students.mit.edu",     {"designation": "Cadet Sergeant"}),
            ("placement_head",  "Rahul Mehta",       Roles.PLACEMENT,       "placement@mit.edu",        {"designation": "Placement Coordinator"}),
            ("faculty_ad",      "Dr. Sanjay Kumar",  Roles.FACULTY_ADVISOR, "fa@mit.edu",               {"designation": "Associate Professor", "department": "Computer Science", "emp_id": "EMP001"}),
            ("council_head",    "Sneha Pillai",      Roles.STUDENT_COUNCIL, "sc@students.mit.edu",      {"designation": "General Secretary"}),
            ("welfare_head",    "Ms. Anitha Rao",    Roles.STUDENT_WELFARE, "sw@mit.edu",               {"designation": "Dean, Student Welfare", "emp_id": "EMP002"}),
            ("administration",  "Mr. Vivek Menon",   Roles.ADMINISTRATION,  "admin.office@mit.edu",     {"designation": "Administrative Officer"}),
            ("security_head",   "Capt. Rajan Singh", Roles.SECURITY_HEAD,   "security@mit.edu",         {"designation": "Head of Security"}),
        ]

        users = {}
        club_members = {}
        for username, display_name, role_name, email, extras in user_specs:
            if User.objects.filter(username=username).exists():
                user = User.objects.get(username=username)
                user.name = display_name
                user.email = email
                user.role = roles[role_name]
                user.set_password(DEFAULT_PASSWORD)
                user.save(update_fields=["name", "email", "role", "password"])
                self._create_profile(user, role_name, extras)
                self.stdout.write(skip(f"{username} ({role_name})"))
            else:
                role = roles[role_name]
                user = User.objects.create_user(
                    username=username,
                    password=DEFAULT_PASSWORD,
                    name=display_name,
                    email=email,
                    role=role,
                )
                self._create_profile(user, role_name, extras)
                self.stdout.write(ok(f"{username} ({role_name})"))

            if role_name == Roles.CLUB_MEMBER:
                if Roles.CLUB_MEMBER not in users:
                    users[Roles.CLUB_MEMBER] = user
                club_members[extras.get("club_seed_name", username)] = user
            else:
                users[role_name] = user

        users["club_members"] = club_members

        return users

    def _create_profile(self, user, role_name, extras):
        from users.models import (
            ClubMemberProfile, FacultyAdvisorProfile, StudentCouncilProfile,
            StudentWelfareProfile, AdministrationProfile, SecurityHeadProfile, NCCProfile, PlacementProfile,
        )

        profile_map = {
            Roles.CLUB_MEMBER:    lambda: ClubMemberProfile.objects.get_or_create(
                user=user,
                defaults={"learner_id": extras.get("learner_id", ""), "reg_number": extras.get("reg_number", ""), "post": extras.get("post", "")},
            ),
            Roles.FACULTY_ADVISOR: lambda: FacultyAdvisorProfile.objects.get_or_create(
                user=user,
                defaults={"designation": extras.get("designation", ""), "department": extras.get("department", ""), "emp_id": extras.get("emp_id", "")},
            ),
            Roles.STUDENT_COUNCIL: lambda: StudentCouncilProfile.objects.get_or_create(user=user, defaults={"designation": extras.get("designation", "")}),
            Roles.STUDENT_WELFARE: lambda: StudentWelfareProfile.objects.get_or_create(user=user, defaults={"designation": extras.get("designation", ""), "emp_id": extras.get("emp_id", "")}),
            Roles.ADMINISTRATION: lambda: AdministrationProfile.objects.get_or_create(user=user, defaults={"designation": extras.get("designation", "")}),
            Roles.SECURITY_HEAD:  lambda: SecurityHeadProfile.objects.get_or_create(user=user, defaults={"designation": extras.get("designation", "")}),
            Roles.NCC:            lambda: NCCProfile.objects.get_or_create(user=user, defaults={"designation": extras.get("designation", "")}),
            Roles.PLACEMENT:      lambda: PlacementProfile.objects.get_or_create(user=user, defaults={"designation": extras.get("designation", "")}),
        }

        fn = profile_map.get(role_name)
        if fn:
            fn()

    # ─────────────────────────────────────────────────────────────────────────
    # Venues
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_venues(self):
        specs = [
            {"name": "MIT Auditorium",       "capacity": 800,  "address": "Main Building, MIT Campus",   "is_outdoor": False, "allow_multiple_bookings": False, "description": "Main auditorium for large events and convocations."},
            {"name": "Seminar Hall A",        "capacity": 120,  "address": "Academic Block 1, MIT Campus", "is_outdoor": False, "allow_multiple_bookings": False, "description": "Air-conditioned seminar hall with projector."},
            {"name": "Seminar Hall B",        "capacity": 120,  "address": "Academic Block 2, MIT Campus", "is_outdoor": False, "allow_multiple_bookings": False, "description": "Seminar hall with whiteboard and projector."},
            {"name": "MIT Sports Ground",     "capacity": 2000, "address": "Sports Complex, MIT Campus",   "is_outdoor": True,  "allow_multiple_bookings": True,  "description": "Open ground for sports events and outdoor fests. Supports simultaneous bookings."},
            {"name": "Student Activity Centre", "capacity": 300, "address": "SAC Building, MIT Campus",  "is_outdoor": False, "allow_multiple_bookings": False, "description": "Multi-purpose hall for club activities, GBMs, and workshops."},
        ]

        venues = {}
        for s in specs:
            venue, created = Venue.objects.get_or_create(
                name=s["name"],
                defaults={k: v for k, v in s.items() if k != "name"},
            )
            msg = ok(s["name"]) if created else skip(s["name"])
            self.stdout.write(msg)
            venues[s["name"]] = venue

        return venues

    # ─────────────────────────────────────────────────────────────────────────
    # Clubs
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_clubs(self, users):
        fa_user = users.get(Roles.FACULTY_ADVISOR)
        club_members = users.get("club_members", {})

        specs = [
            {"name": "IEEE MIT Manipal",    "description": "Institute of Electrical and Electronics Engineers student chapter.", "is_banned": False},
            {"name": "Rotaract Club",       "description": "Service club affiliated with Rotary International.",                 "is_banned": False},
            {"name": "Phoenix - The Cultural Club", "description": "Annual cultural fest organising committee.", "is_banned": True, "ban_reason": "Missed multiple approval deadlines and caused venue conflicts in 2025."},
        ]

        clubs = {}
        for s in specs:
            club, created = Club.objects.get_or_create(
                name=s["name"],
                defaults={
                    "description": s["description"],
                    "is_banned": s.get("is_banned", False),
                    "ban_reason": s.get("ban_reason", ""),
                    "banned_at": timezone.now() if s.get("is_banned") else None,
                    "banned_by": users.get(Roles.STUDENT_WELFARE) if s.get("is_banned") else None,
                },
            )
            if fa_user:
                club.faculty_advisors.add(fa_user)
            msg = ok(s["name"] + (" [BANNED]" if s.get("is_banned") else "")) if created else skip(s["name"])
            self.stdout.write(msg)
            clubs[s["name"]] = club

        member_map = {
            "IEEE MIT Manipal": club_members.get("IEEE MIT Manipal") or users.get(Roles.CLUB_MEMBER),
            "Rotaract Club": club_members.get("Rotaract Club"),
            "Phoenix - The Cultural Club": club_members.get("Phoenix - The Cultural Club"),
        }

        from users.models import ClubMemberProfile
        for club_name, member_user in member_map.items():
            if member_user:
                _, created = ClubMember.objects.get_or_create(club=clubs[club_name], user=member_user)
                ClubMemberProfile.objects.filter(user=member_user).update(club=clubs[club_name])
                if created:
                    self.stdout.write(ok(f"  Added {member_user.username} -> {club_name}"))

        return clubs

    # ─────────────────────────────────────────────────────────────────────────
    # Blocked periods
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_blocked_periods(self):
        specs = [
            {"name": "Revels 2026",    "start_date": datetime.date(2026, 3, 20), "end_date": datetime.date(2026, 3, 24)},
            {"name": "TechTatva 2026", "start_date": datetime.date(2026, 9, 18), "end_date": datetime.date(2026, 9, 21)},
            {"name": "Orientation Week 2026", "start_date": datetime.date(2026, 8, 3), "end_date": datetime.date(2026, 8, 7)},
        ]
        for s in specs:
            bp, created = BlockedPeriod.objects.get_or_create(
                name=s["name"],
                defaults={"start_date": s["start_date"], "end_date": s["end_date"]},
            )
            msg = ok(f"{s['name']} ({s['start_date']} - {s['end_date']})") if created else skip(s["name"])
            self.stdout.write(msg)

    def _seed_venue_blocked_periods(self, venues):
        specs = [
            {
                "venue": venues.get("MIT Auditorium"),
                "name": "Annual Maintenance",
                "start_date": datetime.date(2026, 4, 20),
                "end_date": datetime.date(2026, 4, 22),
            },
            {
                "venue": venues.get("Seminar Hall A"),
                "name": "Audio Upgrade",
                "start_date": datetime.date(2026, 5, 2),
                "end_date": datetime.date(2026, 5, 2),
            },
            {
                "venue": venues.get("MIT Sports Ground"),
                "name": "Inter-Hostel Finals",
                "start_date": datetime.date(2026, 6, 14),
                "end_date": datetime.date(2026, 6, 16),
            },
        ]

        for s in specs:
            if not s["venue"]:
                continue
            blocked, created = VenueBlockedPeriod.objects.get_or_create(
                venue=s["venue"],
                name=s["name"],
                defaults={"start_date": s["start_date"], "end_date": s["end_date"]},
            )
            msg = ok(f"{s['venue'].name}: {s['name']} ({s['start_date']} - {s['end_date']})") if created else skip(f"{s['venue'].name}: {s['name']}")
            self.stdout.write(msg)

    # ─────────────────────────────────────────────────────────────────────────
    # Proposals
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_proposals(self, users):
        cm = users.get(Roles.CLUB_MEMBER)
        rotaract_member = users.get("club_members", {}).get("Rotaract Club")
        phoenix_member = users.get("club_members", {}).get("Phoenix - The Cultural Club")
        if not cm:
            return {}

        specs = [
            {
                "name":               "IEEE Workshop on Embedded Systems",
                "description":        "A two-day hands-on workshop covering Arduino and Raspberry Pi, targeting 2nd and 3rd year students.",
                "requested_date":     timezone.make_aware(datetime.datetime(2026, 7, 10, 9, 0)),
                "duration_in_minutes": 480,
                "attendees":          80,
                "status":             Proposal.STATUS_PENDING,
            },
            {
                "name":               "Rotaract Annual Service Day",
                "description":        "Community service drive - blood donation camp and awareness activities on campus.",
                "requested_date":     timezone.make_aware(datetime.datetime(2026, 8, 5, 8, 0)),
                "duration_in_minutes": 360,
                "attendees":          150,
                "status":             Proposal.STATUS_APPROVED,
            },
            {
                "name":               "Phoenix Cultural Night",
                "description":        "Large-scale cultural showcase proposal requiring multiple venue and security checks.",
                "requested_date":     timezone.make_aware(datetime.datetime(2026, 10, 12, 18, 0)),
                "duration_in_minutes": 300,
                "attendees":          250,
                "status":             Proposal.STATUS_REJECTED,
                "rejection_reason":   "Venue conflict and missing budget approval.",
            },
        ]

        proposals = {}
        proposal_owners = [cm, rotaract_member or cm, phoenix_member or cm]
        for s, owner in zip(specs, proposal_owners):
            if Proposal.objects.filter(name=s["name"], user=owner).exists():
                p = Proposal.objects.get(name=s["name"], user=owner)
                self.stdout.write(skip(s["name"]))
            else:
                proposal_data = dict(s)
                rejection_reason = proposal_data.pop("rejection_reason", "")
                p = Proposal.objects.create(user=owner, **proposal_data)
                if rejection_reason:
                    p.rejection_reason = rejection_reason
                    p.save(update_fields=["rejection_reason"])
                status_label = {0: "Pending", 1: "Approved", 2: "Rejected"}[s["status"]]
                self.stdout.write(ok(f"{s['name']} [{status_label}]"))
            proposals[s["name"]] = p

        return proposals

    # ─────────────────────────────────────────────────────────────────────────
    # Bookings
    # ─────────────────────────────────────────────────────────────────────────

    def _seed_bookings(self, users, venues, clubs, proposals):
        cm   = users.get(Roles.CLUB_MEMBER)
        rotaract_member = users.get("club_members", {}).get("Rotaract Club")
        phoenix_member = users.get("club_members", {}).get("Phoenix - The Cultural Club")
        fa   = users.get(Roles.FACULTY_ADVISOR)
        sc   = users.get(Roles.STUDENT_COUNCIL)
        sw   = users.get(Roles.STUDENT_WELFARE)
        adm  = users.get(Roles.ADMINISTRATION)
        sh   = users.get(Roles.SECURITY_HEAD)
        ncc  = users.get(Roles.NCC)
        placement = users.get(Roles.PLACEMENT)

        auditorium = venues.get("MIT Auditorium")
        seminar_a  = venues.get("Seminar Hall A")
        seminar_b  = venues.get("Seminar Hall B")
        sac        = venues.get("Student Activity Centre")
        ieee_club  = clubs.get("IEEE MIT Manipal")
        rotaract_club = clubs.get("Rotaract Club")
        phoenix_club = clubs.get("Phoenix - The Cultural Club")
        approved_proposal = proposals.get("Rotaract Annual Service Day")
        rejected_proposal = proposals.get("Phoenix Cultural Night")

        if not all([cm, rotaract_member, phoenix_member, fa, sc, sw, adm, sh, ncc, placement, auditorium, seminar_a, seminar_b, ieee_club, rotaract_club, phoenix_club]):
            self.stdout.write(self.style.WARNING("  Skipping bookings - required objects not found."))
            return {}

        bookings = {}

        # ── Booking 1: Club booking - stage 0 (pending FA approval) ──────────
        if not VenueBooking.objects.filter(requester=cm, purpose="Weekly Practice Session", date="2026-06-05").exists():
            b1 = VenueBooking.objects.create(
                requester=cm,
                requester_type=VenueBooking.TYPE_CLUB,
                venue=seminar_a,
                club=ieee_club,
                event_type=VenueBooking.EVENT_PRACTICE,
                purpose="Weekly Practice Session",
                description="Regular weekly PCB design practice for club members.",
                approval_stage=0,
                status=VenueBooking.STATUS_PENDING,
                date=datetime.date(2026, 6, 5),
                end_date=datetime.date(2026, 6, 5),
                start_time=datetime.time(15, 0),
                end_time=datetime.time(17, 0),
                attendees=25,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            self.stdout.write(ok("Club booking - Pending (awaiting FA approval at stage 0)"))
            create_notification(cm, "Booking Submitted", f"Your booking for {seminar_a.name} on 05 Jun has been submitted and is awaiting Faculty Advisor approval.")
        else:
            self.stdout.write(skip("Club booking - stage 0"))
            b1 = VenueBooking.objects.get(requester=cm, purpose="Weekly Practice Session", date="2026-06-05")
        bookings["club_pending_fa"] = b1

        # ── Booking 2: Club booking - stage 2 (approved by FA + SC, awaiting SW) ──
        if not VenueBooking.objects.filter(requester=cm, purpose="IEEE GBM - Q2 Review", date="2026-07-12").exists():
            b2 = VenueBooking.objects.create(
                requester=cm,
                requester_type=VenueBooking.TYPE_CLUB,
                venue=auditorium,
                club=ieee_club,
                event_type=VenueBooking.EVENT_GBM,
                purpose="IEEE GBM - Q2 Review",
                description="General body meeting to review Q2 activities and plan Q3.",
                approval_stage=2,
                status=VenueBooking.STATUS_PENDING,
                date=datetime.date(2026, 7, 12),
                end_date=datetime.date(2026, 7, 12),
                start_time=datetime.time(17, 0),
                end_time=datetime.time(19, 0),
                attendees=80,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            BookingApproval.objects.get_or_create(booking=b2, stage=0, defaults={"approver": fa, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved. Looks good."})
            BookingApproval.objects.get_or_create(booking=b2, stage=1, defaults={"approver": sc, "status": BookingApproval.STATUS_APPROVED, "comments": "Student Council approves."})
            self.stdout.write(ok("Club GBM booking - Pending (stage 2, awaiting SW approval)"))
            create_notification(cm, "Booking Update", f"Your GBM booking has been approved by Faculty Advisor and Student Council. Awaiting Student Welfare approval.")
        else:
            self.stdout.write(skip("Club GBM booking - stage 2"))
            b2 = VenueBooking.objects.get(requester=cm, purpose="IEEE GBM - Q2 Review", date="2026-07-12")
        bookings["club_pending_sw"] = b2

        # ── Booking 3: Club booking - rejected at Student Council stage ──────
        if not VenueBooking.objects.filter(requester=phoenix_member, purpose="Phoenix Annual Night", date="2026-09-05").exists():
            b3 = VenueBooking.objects.create(
                requester=phoenix_member,
                requester_type=VenueBooking.TYPE_CLUB,
                venue=auditorium,
                club=phoenix_club,
                event_type=VenueBooking.EVENT_EVENT,
                purpose="Phoenix Annual Night",
                description="A large-scale cultural night that conflicts with the fest schedule.",
                approval_stage=1,
                status=VenueBooking.STATUS_REJECTED,
                date=datetime.date(2026, 9, 5),
                end_date=datetime.date(2026, 9, 5),
                start_time=datetime.time(18, 0),
                end_time=datetime.time(21, 0),
                attendees=220,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            BookingApproval.objects.get_or_create(booking=b3, stage=0, defaults={"approver": fa, "status": BookingApproval.STATUS_APPROVED, "comments": "Initial review passed."})
            BookingApproval.objects.get_or_create(booking=b3, stage=1, defaults={"approver": sc, "status": BookingApproval.STATUS_REJECTED, "comments": "Clashes with blocked venue dates."})
            self.stdout.write(ok("Phoenix booking - Rejected at Student Council stage"))
            create_notification(phoenix_member, "Booking Rejected", "Your Phoenix Annual Night booking was rejected at Student Council review due to schedule conflicts.")
        else:
            self.stdout.write(skip("Phoenix booking - rejected"))
            b3 = VenueBooking.objects.get(requester=phoenix_member, purpose="Phoenix Annual Night", date="2026-09-05")
        bookings["club_rejected_sc"] = b3

        # ── Booking 4: NCC booking - fully approved ───────────────────────────
        if not VenueBooking.objects.filter(requester=ncc, purpose="NCC Annual Camp Briefing", date="2026-05-20").exists():
            b4 = VenueBooking.objects.create(
                requester=ncc,
                requester_type=VenueBooking.TYPE_NCC,
                venue=sac or seminar_a,
                event_type=VenueBooking.EVENT_GBM,
                purpose="NCC Annual Camp Briefing",
                description="Pre-camp briefing for all NCC cadets attending the state-level annual training camp.",
                approval_stage=3,
                status=VenueBooking.STATUS_APPROVED,
                date=datetime.date(2026, 5, 20),
                end_date=datetime.date(2026, 5, 20),
                start_time=datetime.time(10, 0),
                end_time=datetime.time(12, 0),
                attendees=60,
                priority=VenueBooking.PRIORITY_NCC,
            )
            BookingApproval.objects.get_or_create(booking=b4, stage=0, defaults={"approver": sw, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved by Student Welfare."})
            BookingApproval.objects.get_or_create(booking=b4, stage=1, defaults={"approver": adm, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved by Administration."})
            BookingApproval.objects.get_or_create(booking=b4, stage=2, defaults={"approver": sh, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved by Security Head."})
            self.stdout.write(ok("NCC booking - Fully Approved"))
            create_notification(ncc, "Booking Approved", f"Your NCC briefing booking for 20 May at {sac or seminar_a} has been fully approved.")
        else:
            self.stdout.write(skip("NCC booking - approved"))
            b4 = VenueBooking.objects.get(requester=ncc, purpose="NCC Annual Camp Briefing", date="2026-05-20")
        bookings["ncc_approved"] = b4

        # ── Booking 5: Club Event - approved (with proposal) ─────────────────
        if approved_proposal and not VenueBooking.objects.filter(requester=cm, purpose="Rotaract Annual Service Day", date="2026-08-05").exists():
            b5 = VenueBooking.objects.create(
                requester=rotaract_member,
                requester_type=VenueBooking.TYPE_CLUB,
                venue=auditorium,
                club=rotaract_club,
                proposal=approved_proposal,
                event_type=VenueBooking.EVENT_EVENT,
                purpose="Rotaract Annual Service Day",
                description="Campus event with blood donation camp and awareness programmes.",
                approval_stage=5,
                status=VenueBooking.STATUS_APPROVED,
                date=datetime.date(2026, 8, 5),
                end_date=datetime.date(2026, 8, 5),
                start_time=datetime.time(8, 0),
                end_time=datetime.time(14, 0),
                attendees=150,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            BookingApproval.objects.get_or_create(booking=b5, stage=0, defaults={"approver": fa, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            BookingApproval.objects.get_or_create(booking=b5, stage=1, defaults={"approver": sc, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            BookingApproval.objects.get_or_create(booking=b5, stage=2, defaults={"approver": sw, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            BookingApproval.objects.get_or_create(booking=b5, stage=3, defaults={"approver": adm, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            BookingApproval.objects.get_or_create(booking=b5, stage=4, defaults={"approver": sh, "status": BookingApproval.STATUS_APPROVED, "comments": "All clear."})
            self.stdout.write(ok("Club Event booking (with proposal) - Fully Approved"))
        else:
            self.stdout.write(skip("Club Event booking"))
            b5 = VenueBooking.objects.get(requester=rotaract_member, purpose="Rotaract Annual Service Day", date="2026-08-05")
        bookings["rotaract_event_approved"] = b5

        # ── Booking 6: Placement booking - pending ───────────────────────────
        if not VenueBooking.objects.filter(requester=placement, purpose="Placement Interview Prep", date="2026-07-20").exists():
            b6 = VenueBooking.objects.create(
                requester=placement,
                requester_type=VenueBooking.TYPE_PLACEMENT,
                venue=seminar_b,
                event_type=VenueBooking.EVENT_PRACTICE,
                purpose="Placement Interview Prep",
                description="Mock interview and placement orientation session.",
                approval_stage=0,
                status=VenueBooking.STATUS_PENDING,
                date=datetime.date(2026, 7, 20),
                end_date=datetime.date(2026, 7, 20),
                start_time=datetime.time(11, 0),
                end_time=datetime.time(13, 0),
                attendees=40,
                priority=VenueBooking.PRIORITY_PLACEMENT,
                banners_required=1,
                audio_visual_required=2,
            )
            self.stdout.write(ok("Placement booking - Pending"))
            create_notification(placement, "Booking Submitted", "Your placement prep booking has been submitted and is awaiting review.")
        else:
            self.stdout.write(skip("Placement booking - pending"))
            b6 = VenueBooking.objects.get(requester=placement, purpose="Placement Interview Prep", date="2026-07-20")
        bookings["placement_pending"] = b6

        # ── Booking 7: Student Welfare booking - pending at Security Head ──
        if not VenueBooking.objects.filter(requester=sw, purpose="Student Welfare Open House", date="2026-07-28").exists():
            b7 = VenueBooking.objects.create(
                requester=sw,
                requester_type=VenueBooking.TYPE_STUDENT_WELFARE,
                venue=sac,
                event_type=VenueBooking.EVENT_EVENT,
                purpose="Student Welfare Open House",
                description="Student support and grievance awareness program.",
                approval_stage=1,
                status=VenueBooking.STATUS_PENDING,
                date=datetime.date(2026, 7, 28),
                end_date=datetime.date(2026, 7, 28),
                start_time=datetime.time(14, 0),
                end_time=datetime.time(16, 0),
                attendees=70,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            BookingApproval.objects.get_or_create(booking=b7, stage=0, defaults={"approver": adm, "status": BookingApproval.STATUS_APPROVED, "comments": "Administration cleared the event."})
            self.stdout.write(ok("Student Welfare booking - Pending at Security Head stage"))
        else:
            self.stdout.write(skip("Student Welfare booking"))
            b7 = VenueBooking.objects.get(requester=sw, purpose="Student Welfare Open House", date="2026-07-28")
        bookings["student_welfare_pending"] = b7

        # ── Booking 8: Student Council booking - pending at Administration ─
        if not VenueBooking.objects.filter(requester=sc, purpose="Council Coordination Meet", date="2026-07-30").exists():
            b8 = VenueBooking.objects.create(
                requester=sc,
                requester_type=VenueBooking.TYPE_STUDENT_COUNCIL,
                venue=seminar_a,
                event_type=VenueBooking.EVENT_GBM,
                purpose="Council Coordination Meet",
                description="Internal planning and venue coordination review.",
                approval_stage=1,
                status=VenueBooking.STATUS_PENDING,
                date=datetime.date(2026, 7, 30),
                end_date=datetime.date(2026, 7, 30),
                start_time=datetime.time(9, 30),
                end_time=datetime.time(11, 0),
                attendees=20,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            BookingApproval.objects.get_or_create(booking=b8, stage=0, defaults={"approver": sw, "status": BookingApproval.STATUS_APPROVED, "comments": "Student Welfare approved this coordination session."})
            self.stdout.write(ok("Student Council booking - Pending at Administration stage"))
        else:
            self.stdout.write(skip("Student Council booking"))
            b8 = VenueBooking.objects.get(requester=sc, purpose="Council Coordination Meet", date="2026-07-30")
        bookings["student_council_pending"] = b8

        # ── Booking 9: Administration booking - auto approved ───────────────
        if not VenueBooking.objects.filter(requester=adm, purpose="Administrative Briefing", date="2026-06-18").exists():
            b9 = VenueBooking.objects.create(
                requester=adm,
                requester_type=VenueBooking.TYPE_ADMINISTRATION,
                venue=seminar_b,
                event_type=VenueBooking.EVENT_GBM,
                purpose="Administrative Briefing",
                description="Internal admin coordination meeting.",
                approval_stage=0,
                status=VenueBooking.STATUS_APPROVED,
                date=datetime.date(2026, 6, 18),
                end_date=datetime.date(2026, 6, 18),
                start_time=datetime.time(10, 30),
                end_time=datetime.time(11, 30),
                attendees=12,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            self.stdout.write(ok("Administration booking - Auto approved"))
        else:
            self.stdout.write(skip("Administration booking"))
            b9 = VenueBooking.objects.get(requester=adm, purpose="Administrative Briefing", date="2026-06-18")
        bookings["administration_auto"] = b9

        # ── Booking 10: Security Head booking - auto approved ───────────────
        if not VenueBooking.objects.filter(requester=sh, purpose="Campus Security Drill", date="2026-06-22").exists():
            b10 = VenueBooking.objects.create(
                requester=sh,
                requester_type=VenueBooking.TYPE_SECURITY_HEAD,
                venue=auditorium,
                event_type=VenueBooking.EVENT_PUBLICITY,
                purpose="Campus Security Drill",
                description="Mock drill to test emergency response readiness.",
                approval_stage=0,
                status=VenueBooking.STATUS_APPROVED,
                date=datetime.date(2026, 6, 22),
                end_date=datetime.date(2026, 6, 22),
                start_time=datetime.time(7, 0),
                end_time=datetime.time(8, 30),
                attendees=30,
                priority=VenueBooking.PRIORITY_CLUB,
            )
            self.stdout.write(ok("Security Head booking - Auto approved"))
        else:
            self.stdout.write(skip("Security Head booking"))
            b10 = VenueBooking.objects.get(requester=sh, purpose="Campus Security Drill", date="2026-06-22")
        bookings["security_auto"] = b10

        # ── Booking 11: Club booking requiring equipment revision ───────────
        if not VenueBooking.objects.filter(requester=cm, purpose="IEEE Robotics Expo", date="2026-08-15").exists():
            b11 = VenueBooking.objects.create(
                requester=cm,
                requester_type=VenueBooking.TYPE_CLUB,
                venue=auditorium,
                club=ieee_club,
                event_type=VenueBooking.EVENT_EVENT,
                purpose="IEEE Robotics Expo",
                description="Exhibition of student robotics projects with a large AV requirement.",
                approval_stage=4,
                status=VenueBooking.STATUS_PENDING,
                date=datetime.date(2026, 8, 15),
                end_date=datetime.date(2026, 8, 15),
                start_time=datetime.time(13, 0),
                end_time=datetime.time(18, 0),
                attendees=180,
                priority=VenueBooking.PRIORITY_CLUB,
                banners_required=3,
                posters_required=10,
                display_boards_required=2,
                information_desk_required=1,
                audio_visual_required=4,
                other_equipment="Stage lighting and portable mic system",
            )
            BookingApproval.objects.get_or_create(booking=b11, stage=0, defaults={"approver": fa, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            BookingApproval.objects.get_or_create(booking=b11, stage=1, defaults={"approver": sc, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            BookingApproval.objects.get_or_create(booking=b11, stage=2, defaults={"approver": sw, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved, but equipment needs review."})
            BookingApproval.objects.get_or_create(booking=b11, stage=3, defaults={"approver": adm, "status": BookingApproval.STATUS_APPROVED, "comments": "Approved."})
            self.stdout.write(ok("IEEE Robotics Expo - Pending security review with equipment revision"))
        else:
            self.stdout.write(skip("IEEE Robotics Expo"))
            b11 = VenueBooking.objects.get(requester=cm, purpose="IEEE Robotics Expo", date="2026-08-15")
        bookings["equipment_revision"] = b11

        return bookings

    def _seed_notifications(self, users, bookings):
        specs = [
            {"user": users.get(Roles.CLUB_MEMBER), "title": "Booking Submitted", "message": f"{bookings['club_pending_fa'].purpose} is awaiting Faculty Advisor approval.", "is_read": False},
            {"user": users.get("club_members", {}).get("Rotaract Club"), "title": "Proposal Approved", "message": "Your Rotaract service day proposal has been approved.", "is_read": True},
            {"user": users.get("club_members", {}).get("Phoenix - The Cultural Club"), "title": "Booking Rejected", "message": f"{bookings['club_rejected_sc'].purpose} was rejected due to venue conflicts.", "is_read": False},
            {"user": users.get(Roles.NCC), "title": "NCC Booking Approved", "message": f"{bookings['ncc_approved'].purpose} is fully approved.", "is_read": True},
            {"user": users.get(Roles.PLACEMENT), "title": "Placement Booking Pending", "message": f"{bookings['placement_pending'].purpose} is waiting for review.", "is_read": False},
            {"user": users.get(Roles.ADMINISTRATION), "title": "Admin Action Required", "message": f"{bookings['student_council_pending'].purpose} is ready for your stage of approval.", "is_read": False},
            {"user": users.get(Roles.SECURITY_HEAD), "title": "Security Drill Scheduled", "message": f"{bookings['security_auto'].purpose} has been auto-approved.", "is_read": True},
        ]

        for s in specs:
            user = s["user"]
            if not user:
                continue
            exists = Notification.objects.filter(user=user, title=s["title"], message=s["message"]).exists()
            if exists:
                self.stdout.write(skip(f"{user.username}: {s['title']}"))
                continue
            Notification.objects.create(user=user, title=s["title"], message=s["message"], is_read=s["is_read"])
            self.stdout.write(ok(f"{user.username}: {s['title']}"))

    def _seed_important_messages(self, users):
        specs = [
            {"title": "Venue maintenance window", "message": "Auditorium maintenance runs this week; bookings there may be redirected.", "priority": ImportantDashboardMessage.PRIORITY_HIGH, "is_active": True},
            {"title": "Upcoming fest blackout", "message": "Blocked periods are active for the main fest windows. Check venue calendars before booking.", "priority": ImportantDashboardMessage.PRIORITY_CRITICAL, "is_active": True},
            {"title": "Old notice archive", "message": "This inactive notice is kept as a mock historical record.", "priority": ImportantDashboardMessage.PRIORITY_HIGH, "is_active": False},
        ]

        created_by = users.get(Roles.ADMIN)
        for s in specs:
            exists = ImportantDashboardMessage.objects.filter(title=s["title"], message=s["message"], priority=s["priority"]).exists()
            if exists:
                self.stdout.write(skip(s["title"]))
                continue
            ImportantDashboardMessage.objects.create(created_by=created_by, **s)
            self.stdout.write(ok(s["title"]))

    def _seed_equipment_revision_requests(self, users, bookings):
        sh = users.get(Roles.SECURITY_HEAD)
        booking = bookings.get("equipment_revision")
        if not booking or not sh:
            return

        exists = EquipmentRevisionRequest.objects.filter(booking=booking, requested_by=sh, reason="Please reduce AV load and confirm stage lighting support.").exists()
        if exists:
            self.stdout.write(skip(f"Equipment revision for booking #{booking.id}"))
            return

        EquipmentRevisionRequest.objects.create(
            booking=booking,
            requested_by=sh,
            reason="Please reduce AV load and confirm stage lighting support.",
        )
        self.stdout.write(ok(f"Equipment revision for booking #{booking.id}"))

    # ─────────────────────────────────────────────────────────────────────────
    # Summary
    # ─────────────────────────────────────────────────────────────────────────

    def _print_credentials(self, users):
        self.stdout.write(h("-- Sample login credentials (all passwords: VenueNest@2026) --\n"))
        rows = [
            ("admin",          "Admin",          "Full access, bypasses all permission checks"),
            ("club_member",    "ClubMember",     "Create bookings, proposals, view own data"),
            ("ncc_cadet",      "NCC",            "Create NCC bookings (2-stage workflow)"),
            ("placement_head", "Placement",      "Create placement bookings"),
            ("faculty_ad",     "FacultyAdvisor", "Stage-0 approver for club bookings"),
            ("council_head",   "StudentCouncil", "Stage-1 approver for club bookings"),
            ("welfare_head",   "StudentWelfare", "Approve proposals + mid-chain approver"),
            ("administration", "Administration", "Stage before SecurityHead in approval workflows"),
            ("security_head",  "SecurityHead",   "Final approver for all workflows"),
        ]
        self.stdout.write(f"  {'Username':<18} {'Role':<18} {'Notes'}")
        self.stdout.write(f"  {'-'*18} {'-'*18} {'-'*45}")
        for uname, role, notes in rows:
            self.stdout.write(f"  {uname:<18} {role:<18} {notes}")
        self.stdout.write("")
