from rest_framework.views import APIView
from rest_framework.response import Response
from datetime import timedelta

from .models import Proposal
from .serializers import ProposalSerializer
from users.constants import Roles


class ProposalListCreateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        proposals = Proposal.objects.filter(user_id=request.session["user_id"])
        return Response(ProposalSerializer(proposals, many=True).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        serializer = ProposalSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        from users.models import User
        try:
            user = User.objects.get(pk=request.session["user_id"])
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        proposal = serializer.save(user=user)
        return Response(ProposalSerializer(proposal).data, status=201)


class ProposalDetailView(APIView):
    authentication_classes = []
    permission_classes = []

    def _get(self, pk, user_id):
        try:
            return Proposal.objects.get(pk=pk, user_id=user_id)
        except Proposal.DoesNotExist:
            return None

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        proposal = self._get(pk, request.session["user_id"])
        if not proposal:
            return Response({"error": "Proposal not found."}, status=404)
        return Response(ProposalSerializer(proposal).data)

    def put(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        proposal = self._get(pk, request.session["user_id"])
        if not proposal:
            return Response({"error": "Proposal not found."}, status=404)
        if proposal.status != Proposal.STATUS_PENDING:
            return Response({"error": "Only pending proposals can be updated."}, status=400)
        serializer = ProposalSerializer(proposal, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        proposal = self._get(pk, request.session["user_id"])
        if not proposal:
            return Response({"error": "Proposal not found."}, status=404)
        proposal.delete()
        return Response(status=204)


class PendingProposalsView(APIView):
    """StudentWelfare only: list all pending proposals."""
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") not in (Roles.STUDENT_WELFARE, Roles.ADMIN):
            return Response({"error": "Permission denied."}, status=403)
        proposals = Proposal.objects.filter(status=Proposal.STATUS_PENDING)
        return Response(ProposalSerializer(proposals, many=True).data)


class AllProposalsView(APIView):
    """Admin only: list all proposals regardless of status."""
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") != Roles.ADMIN:
            return Response({"error": "Permission denied."}, status=403)
        proposals = Proposal.objects.select_related("user").order_by("-created_at")
        return Response(ProposalSerializer(proposals, many=True).data)


class ReviewProposalsView(APIView):
    """Admin and StudentWelfare: list all proposals for review."""
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") not in (Roles.ADMIN, Roles.STUDENT_WELFARE):
            return Response({"error": "Permission denied."}, status=403)
        proposals = Proposal.objects.select_related("user").order_by("-created_at")
        return Response(ProposalSerializer(proposals, many=True).data)


class ApproveProposalView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") not in (Roles.STUDENT_WELFARE, Roles.ADMIN):
            return Response({"error": "Permission denied."}, status=403)
        try:
            proposal = Proposal.objects.get(pk=pk)
        except Proposal.DoesNotExist:
            return Response({"error": "Proposal not found."}, status=404)
        if proposal.status != Proposal.STATUS_PENDING:
            return Response({"error": "Proposal is not pending."}, status=400)
        comment = request.data.get("comment", "").strip()
        proposal.status = Proposal.STATUS_APPROVED
        proposal.rejection_reason = comment
        proposal.save()
        return Response(ProposalSerializer(proposal).data)


class RejectProposalView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") not in (Roles.STUDENT_WELFARE, Roles.ADMIN):
            return Response({"error": "Permission denied."}, status=403)
        try:
            proposal = Proposal.objects.get(pk=pk)
        except Proposal.DoesNotExist:
            return Response({"error": "Proposal not found."}, status=404)
        if proposal.status != Proposal.STATUS_PENDING:
            return Response({"error": "Proposal is not pending."}, status=400)
        reason = request.data.get("reason", "").strip()
        if not reason:
            return Response({"error": "Rejection reason is required."}, status=400)
        proposal.status = Proposal.STATUS_REJECTED
        proposal.rejection_reason = reason
        proposal.save()
        return Response(ProposalSerializer(proposal).data)


class NearbyApprovedProposalsView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") not in (Roles.STUDENT_WELFARE, Roles.ADMIN):
            return Response({"error": "Permission denied."}, status=403)

        try:
            proposal = Proposal.objects.get(pk=pk)
        except Proposal.DoesNotExist:
            return Response({"error": "Proposal not found."}, status=404)

        window_start = proposal.requested_date - timedelta(days=7)
        window_end = proposal.requested_date + timedelta(days=7)

        approved_proposals = Proposal.objects.filter(
            status=Proposal.STATUS_APPROVED,
            requested_date__range=(window_start, window_end),
        ).exclude(pk=proposal.pk).select_related("user").order_by("requested_date")

        data = ProposalSerializer(approved_proposals, many=True).data

        return Response({
            "window_start": window_start,
            "window_end": window_end,
            "accepted_proposals": data,
        })


class AdminDeleteApprovedProposalView(APIView):
    authentication_classes = []
    permission_classes = []

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") != Roles.ADMIN:
            return Response({"error": "Permission denied."}, status=403)

        try:
            proposal = Proposal.objects.get(pk=pk)
        except Proposal.DoesNotExist:
            return Response({"error": "Proposal not found."}, status=404)

        proposal.delete()
        return Response(status=204)
