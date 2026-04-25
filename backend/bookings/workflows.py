"""
Approval workflow definitions for VenueNest.

Each requester_type maps to an ordered list of role names that must approve
the booking before it is confirmed. The index in the list corresponds to
approval_stage on the VenueBooking model.

SecurityHead has an empty workflow - bookings auto-approve immediately.
Club workflow is venue-aware:
- Indoor: Faculty Advisor -> Student Council -> Student Welfare -> Administration
- Outdoor: Faculty Advisor -> Student Council -> Student Welfare -> Administration -> Security Head
"""
from users.constants import Roles

APPROVAL_WORKFLOWS = {
    "club_outdoor": [
        Roles.FACULTY_ADVISOR,
        Roles.STUDENT_COUNCIL,
        Roles.STUDENT_WELFARE,
        Roles.ADMINISTRATION,
        Roles.SECURITY_HEAD,
    ],
    "club_indoor": [
        Roles.FACULTY_ADVISOR,
        Roles.STUDENT_COUNCIL,
        Roles.STUDENT_WELFARE,
        Roles.ADMINISTRATION,
    ],
    "ncc": [
        Roles.STUDENT_WELFARE,
        Roles.ADMINISTRATION,
        Roles.SECURITY_HEAD,
    ],
    "placement": [
        Roles.STUDENT_WELFARE,
        Roles.ADMINISTRATION,
        Roles.SECURITY_HEAD,
    ],
    "student_welfare": [
        Roles.ADMINISTRATION,
        Roles.SECURITY_HEAD,
    ],
    "student_council": [
        Roles.STUDENT_WELFARE,
        Roles.ADMINISTRATION,
        Roles.SECURITY_HEAD,
    ],
    "administration": [],  # auto-approved on creation
    "security_head": [],  # auto-approved on creation
}


def get_workflow(requester_type: str, is_outdoor: bool | None = None) -> list:
    """
    Return the ordered list of approver role names for the given requester type.

    For requester_type="club", the workflow depends on venue type:
    - is_outdoor=True  -> includes Security Head final stage
    - is_outdoor=False -> final stage is Administration

    If is_outdoor is not provided for club, outdoor workflow is used by default.
    """
    requester = requester_type.lower()
    if requester == "club":
        return APPROVAL_WORKFLOWS["club_outdoor"] if is_outdoor is not False else APPROVAL_WORKFLOWS["club_indoor"]
    return APPROVAL_WORKFLOWS.get(requester, [])


def get_expected_approver(requester_type: str, stage: int, is_outdoor: bool | None = None):
    """
    Return the role name of the approver expected at the given stage,
    or None if the stage is out of range.
    """
    workflow = get_workflow(requester_type, is_outdoor=is_outdoor)
    if stage >= len(workflow):
        return None
    return workflow[stage]


def is_final_stage(requester_type: str, stage: int, is_outdoor: bool | None = None) -> bool:
    workflow = get_workflow(requester_type, is_outdoor=is_outdoor)
    if not workflow:
        return True
    return stage == len(workflow) - 1
