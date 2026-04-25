class Roles:
    ADMIN = "Admin"
    CLUB_MEMBER = "ClubMember"
    NCC = "NCC"
    PLACEMENT = "Placement"
    FACULTY_ADVISOR = "FacultyAdvisor"
    STUDENT_COUNCIL = "StudentCouncil"
    STUDENT_WELFARE = "StudentWelfare"
    ADMINISTRATION = "Administration"
    SECURITY_HEAD = "SecurityHead"

    ALL = [
        ADMIN,
        CLUB_MEMBER,
        NCC,
        PLACEMENT,
        FACULTY_ADVISOR,
        STUDENT_COUNCIL,
        STUDENT_WELFARE,
        ADMINISTRATION,
        SECURITY_HEAD,
    ]

# Roles that can approve bookings
APPROVER_ROLES = [
    Roles.FACULTY_ADVISOR,
    Roles.STUDENT_COUNCIL,
    Roles.STUDENT_WELFARE,
    Roles.ADMINISTRATION,
    Roles.SECURITY_HEAD,
]

# Common permission names
class Permissions:
    BOOKING_CREATE = "booking.create"
    BOOKING_READ = "booking.read"
    BOOKING_UPDATE = "booking.update"
    BOOKING_DELETE = "booking.delete"
    VENUE_CREATE = "venue.create"
    VENUE_READ = "venue.read"
    VENUE_UPDATE = "venue.update"
    VENUE_DELETE = "venue.delete"
    CLUB_CREATE = "club.create"
    CLUB_READ = "club.read"
    CLUB_UPDATE = "club.update"
    CLUB_DELETE = "club.delete"
    ANALYTICS_READ = "analytics.read"
