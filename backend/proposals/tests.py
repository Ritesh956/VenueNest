import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import datetime
from django.core.files.uploadedfile import SimpleUploadedFile
from tests_common import SWVistaTestCase, make_user, make_proposal
from users.constants import Roles
from proposals.models import Proposal


class ProposalListCreateTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("proposer", Roles.CLUB_MEMBER)
        self.login_as(self.user)

    def _valid_payload(self):
        return {
            "name": "Annual Tech Fest",
            "description": "A great festival",
            "requested_date": "2026-09-01T10:00:00",
            "duration_in_minutes": 180,
            "attendees": 200,
        }

    def test_create_proposal(self):
        res = self.api_post("/api/v1/proposals/", self._valid_payload())
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Proposal.objects.filter(name="Annual Tech Fest").exists())

    def test_create_proposal_missing_fields(self):
        res = self.api_post("/api/v1/proposals/", {"name": "Incomplete"})
        self.assertEqual(res.status_code, 400)

    def test_list_own_proposals(self):
        make_proposal(self.user)
        other = make_user("other_proposer", Roles.CLUB_MEMBER)
        make_proposal(other)
        res = self.api_get("/api/v1/proposals/")
        self.assertEqual(res.status_code, 200)
        # Should only see own proposals
        for p in res.json():
            self.assertEqual(p["user"], self.user.pk)

    def test_unauthenticated_blocked(self):
        self.logout()
        res = self.api_get("/api/v1/proposals/")
        self.assertEqual(res.status_code, 401)

    def test_create_proposal_with_pdf_attachment(self):
        pdf = SimpleUploadedFile(
            "proposal.pdf",
            b"%PDF-1.4\n%test-pdf\n",
            content_type="application/pdf",
        )
        payload = self._valid_payload()
        payload["attachment"] = pdf

        res = self.client.post("/api/v1/proposals/", data=payload)
        self.assertEqual(res.status_code, 201)

        created = Proposal.objects.get(pk=res.json()["id"])
        self.assertTrue(bool(created.attachment))
        self.assertTrue(created.attachment.name.endswith(".pdf"))
        self.assertIsNotNone(res.json().get("attachment_url"))

    def test_create_proposal_rejects_non_pdf_attachment(self):
        txt = SimpleUploadedFile(
            "proposal.txt",
            b"not a pdf",
            content_type="text/plain",
        )
        payload = self._valid_payload()
        payload["attachment"] = txt

        res = self.client.post("/api/v1/proposals/", data=payload)
        self.assertEqual(res.status_code, 400)


class ProposalDetailTests(SWVistaTestCase):
    def setUp(self):
        self.user = make_user("prop_owner", Roles.CLUB_MEMBER)
        self.login_as(self.user)
        self.proposal = make_proposal(self.user)

    def test_get_own_proposal(self):
        res = self.api_get(f"/api/v1/proposals/{self.proposal.pk}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["name"], "Test Proposal")

    def test_get_nonexistent_proposal(self):
        res = self.api_get("/api/v1/proposals/99999/")
        self.assertEqual(res.status_code, 404)

    def test_update_pending_proposal(self):
        res = self.api_put(f"/api/v1/proposals/{self.proposal.pk}/", {
            "name": "Updated Name",
            "description": "Updated",
            "requested_date": "2026-10-01T10:00:00",
            "duration_in_minutes": 90,
            "attendees": 100,
        })
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.name, "Updated Name")

    def test_cannot_update_approved_proposal(self):
        self.proposal.status = Proposal.STATUS_APPROVED
        self.proposal.save()
        res = self.api_put(f"/api/v1/proposals/{self.proposal.pk}/", {"name": "Sneaky Update"})
        self.assertEqual(res.status_code, 400)

    def test_delete_own_proposal(self):
        res = self.api_delete(f"/api/v1/proposals/{self.proposal.pk}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Proposal.objects.filter(pk=self.proposal.pk).exists())

    def test_cannot_see_others_proposal(self):
        other = make_user("other_owner", Roles.CLUB_MEMBER)
        other_prop = make_proposal(other)
        res = self.api_get(f"/api/v1/proposals/{other_prop.pk}/")
        self.assertEqual(res.status_code, 404)


class ProposalApprovalTests(SWVistaTestCase):
    def setUp(self):
        self.sw = make_user("sw_approver", Roles.STUDENT_WELFARE)
        self.proposer = make_user("prop_creator", Roles.CLUB_MEMBER)
        self.proposal = make_proposal(self.proposer)

    def test_student_welfare_can_approve(self):
        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/approve/")
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.STATUS_APPROVED)

    def test_student_welfare_can_approve_with_comment(self):
        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/approve/", {
            "comment": "Looks good from welfare side"
        })
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.STATUS_APPROVED)
        self.assertEqual(self.proposal.rejection_reason, "Looks good from welfare side")

    def test_student_welfare_can_reject_with_reason(self):
        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/reject/", {
            "reason": "Not enough detail"
        })
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.STATUS_REJECTED)

    def test_reject_requires_reason(self):
        self.login_as(self.sw)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/reject/", {})
        self.assertEqual(res.status_code, 400)

    def test_non_sw_cannot_approve(self):
        club_user = make_user("not_sw", Roles.CLUB_MEMBER)
        self.login_as(club_user)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/approve/")
        self.assertEqual(res.status_code, 403)

    def test_pending_proposals_visible_to_sw(self):
        make_proposal(self.proposer)
        make_proposal(self.proposer)
        self.login_as(self.sw)
        res = self.api_get("/api/v1/proposals/pending/")
        self.assertEqual(res.status_code, 200)
        for p in res.json():
            self.assertEqual(p["status"], Proposal.STATUS_PENDING)

    def test_pending_proposals_hidden_from_others(self):
        club_user = make_user("random_club", Roles.CLUB_MEMBER)
        self.login_as(club_user)
        res = self.api_get("/api/v1/proposals/pending/")
        self.assertEqual(res.status_code, 403)

    def test_student_welfare_can_view_accepted_window(self):
        self.login_as(self.sw)
        target = make_proposal(self.proposer)
        target.requested_date = datetime.datetime(2026, 8, 10, 10, 0)
        target.save()

        in_window = make_proposal(self.proposer, status=Proposal.STATUS_APPROVED)
        in_window.requested_date = datetime.datetime(2026, 8, 5, 10, 0)
        in_window.name = "In Window"
        in_window.save()

        out_window = make_proposal(self.proposer, status=Proposal.STATUS_APPROVED)
        out_window.requested_date = datetime.datetime(2026, 8, 25, 10, 0)
        out_window.name = "Out Window"
        out_window.save()

        res = self.api_get(f"/api/v1/proposals/{target.pk}/accepted-window/")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertIn("window_start", body)
        self.assertIn("window_end", body)
        self.assertEqual(len(body["accepted_proposals"]), 1)
        self.assertEqual(body["accepted_proposals"][0]["name"], "In Window")

    def test_non_sw_cannot_view_accepted_window(self):
        club_user = make_user("club_for_window", Roles.CLUB_MEMBER)
        target = make_proposal(self.proposer)
        self.login_as(club_user)
        res = self.api_get(f"/api/v1/proposals/{target.pk}/accepted-window/")
        self.assertEqual(res.status_code, 403)


class AdminProposalTests(SWVistaTestCase):
    def setUp(self):
        self.admin = make_user("admin_user", Roles.ADMIN)
        self.proposer = make_user("admin_prop_creator", Roles.CLUB_MEMBER)
        self.proposal = make_proposal(self.proposer)

    def test_admin_can_see_pending_proposals(self):
        self.login_as(self.admin)
        res = self.api_get("/api/v1/proposals/pending/")
        self.assertEqual(res.status_code, 200)
        for p in res.json():
            self.assertEqual(p["status"], Proposal.STATUS_PENDING)

    def test_admin_can_approve_proposal(self):
        self.login_as(self.admin)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/approve/")
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.STATUS_APPROVED)

    def test_admin_can_reject_proposal_with_reason(self):
        self.login_as(self.admin)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/reject/", {
            "reason": "Admin override rejection"
        })
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.STATUS_REJECTED)
        self.assertEqual(self.proposal.rejection_reason, "Admin override rejection")

    def test_admin_cannot_approve_already_approved_proposal(self):
        self.proposal.status = Proposal.STATUS_APPROVED
        self.proposal.save()
        self.login_as(self.admin)
        res = self.api_post(f"/api/v1/proposals/{self.proposal.pk}/approve/")
        self.assertEqual(res.status_code, 400)

    def test_admin_can_see_all_proposals(self):
        """Admin /proposals/all/ returns proposals of all statuses."""
        make_proposal(self.proposer, status=Proposal.STATUS_APPROVED)
        make_proposal(self.proposer, status=Proposal.STATUS_REJECTED)
        self.login_as(self.admin)
        res = self.api_get("/api/v1/proposals/all/")
        self.assertEqual(res.status_code, 200)
        self.assertGreaterEqual(len(res.json()), 3)

    def test_non_admin_cannot_see_all_proposals(self):
        sw = make_user("sw_for_all", Roles.STUDENT_WELFARE)
        self.login_as(sw)
        res = self.api_get("/api/v1/proposals/all/")
        self.assertEqual(res.status_code, 403)

    def test_unauthenticated_cannot_see_all_proposals(self):
        self.logout()
        res = self.api_get("/api/v1/proposals/all/")
        self.assertEqual(res.status_code, 401)

    def test_admin_can_view_accepted_window(self):
        target = make_proposal(self.proposer)
        target.requested_date = datetime.datetime(2026, 8, 10, 10, 0)
        target.save()

        in_window = make_proposal(self.proposer, status=Proposal.STATUS_APPROVED)
        in_window.requested_date = datetime.datetime(2026, 8, 16, 10, 0)
        in_window.name = "Admin In Window"
        in_window.save()

        self.login_as(self.admin)
        res = self.api_get(f"/api/v1/proposals/{target.pk}/accepted-window/")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(len(body["accepted_proposals"]), 1)
        self.assertEqual(body["accepted_proposals"][0]["name"], "Admin In Window")

    def test_admin_can_hard_delete_approved_proposal(self):
        approved = make_proposal(self.proposer, status=Proposal.STATUS_APPROVED)
        self.login_as(self.admin)

        res = self.api_delete(f"/api/v1/proposals/{approved.pk}/delete-approved/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Proposal.objects.filter(pk=approved.pk).exists())

    def test_admin_can_hard_delete_rejected_proposal(self):
        """
        Admin should be able to delete rejected proposals (and any status).
        """
        rejected = make_proposal(self.proposer, status=Proposal.STATUS_REJECTED)
        self.login_as(self.admin)

        res = self.api_delete(f"/api/v1/proposals/{rejected.pk}/delete-approved/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Proposal.objects.filter(pk=rejected.pk).exists())

    def test_non_admin_cannot_hard_delete_approved_proposal(self):
        approved = make_proposal(self.proposer, status=Proposal.STATUS_APPROVED)
        sw = make_user("sw_no_delete_proposal", Roles.STUDENT_WELFARE)
        self.login_as(sw)

        res = self.api_delete(f"/api/v1/proposals/{approved.pk}/delete-approved/")
        self.assertEqual(res.status_code, 403)
        self.assertTrue(Proposal.objects.filter(pk=approved.pk).exists())
