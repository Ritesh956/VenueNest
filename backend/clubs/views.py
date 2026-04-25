from django.utils import timezone
from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from botocore.exceptions import BotoCoreError, ClientError
import logging
import csv, io

from .models import Club, ClubMember
from .serializers import ClubSerializer, ClubMemberSerializer
from users.constants import Roles
from users.models import User, ClubMemberProfile


logger = logging.getLogger("swvista")


class PublicClubListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        clubs = Club.objects.filter(is_banned=False)
        return Response(ClubSerializer(clubs, many=True, context={"request": request}).data)


class ClubListCreateView(APIView):
    authentication_classes = []
    permission_classes = []
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        clubs = Club.objects.all()
        return Response(ClubSerializer(clubs, many=True, context={"request": request}).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        serializer = ClubSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        club = serializer.save()
        return Response(ClubSerializer(club, context={"request": request}).data, status=201)


class ClubDetailView(APIView):
    authentication_classes = []
    permission_classes = []
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get(self, pk):
        try:
            return Club.objects.get(pk=pk)
        except Club.DoesNotExist:
            return None

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        club = self._get(pk)
        if not club:
            return Response({"error": "Club not found."}, status=404)
        return Response(ClubSerializer(club, context={"request": request}).data)

    def put(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        club = self._get(pk)
        if not club:
            return Response({"error": "Club not found."}, status=404)
        serializer = ClubSerializer(club, data=request.data, partial=True, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        club = self._get(pk)
        if not club:
            return Response({"error": "Club not found."}, status=404)
        club.delete()
        return Response(status=204)


class ClubMyDetailView(APIView):
    authentication_classes = []
    permission_classes = []
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_current_user(self, request):
        user_id = request.session.get("user_id")
        if not user_id:
            return None
        try:
            return User.objects.select_related("club_member_profile__club").get(pk=user_id)
        except User.DoesNotExist:
            return None

    def _get_member_club(self, user):
        try:
            profile = user.club_member_profile
        except ClubMemberProfile.DoesNotExist:
            return None
        return profile.club

    def _authorize_and_get_club(self, request):
        user = self._get_current_user(request)
        if not user:
            return None, Response({"error": "Not authenticated."}, status=401)
        if request.session.get("role") != Roles.CLUB_MEMBER:
            return None, Response({"error": "Only club members can edit club details."}, status=403)
        club = self._get_member_club(user)
        if not club:
            return None, Response({"error": "No club assigned to your profile."}, status=404)
        return club, None

    def get(self, request):
        club, error_response = self._authorize_and_get_club(request)
        if error_response:
            return error_response
        return Response(ClubSerializer(club, context={"request": request}).data)

    def put(self, request):
        club, error_response = self._authorize_and_get_club(request)
        if error_response:
            return error_response

        old_image_name = club.image.name if club.image else None
        payload = {}
        if "description" in request.data:
            payload["description"] = request.data.get("description", "")
        if "image" in request.data:
            payload["image"] = request.data.get("image")

        remove_image = str(request.data.get("remove_image", "")).lower() in {"1", "true", "yes"}

        if not payload and not remove_image:
            return Response(
                {"error": "At least one of description or image must be provided."},
                status=400,
            )

        serializer = ClubSerializer(club, data=payload, partial=True, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        try:
            serializer.save()

            if remove_image and club.image:
                club.image.delete(save=False)
                club.image = None
                club.save(update_fields=["image"])

            new_image_name = club.image.name if club.image else None
            if old_image_name and old_image_name != new_image_name and not remove_image:
                club.image.storage.delete(old_image_name)
        except (BotoCoreError, ClientError) as exc:
            logger.exception("Club logo storage operation failed for club_id=%s", club.pk)
            return Response(
                {
                    "error": "Club logo upload failed. Please verify S3 credentials, bucket access, region, and prefix.",
                    "details": str(exc),
                },
                status=502,
            )
        except Exception as exc:
            logger.exception("Unexpected club update failure for club_id=%s", club.pk)
            return Response({"error": "Club update failed.", "details": str(exc)}, status=500)

        return Response(serializer.data)


class AddMemberView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            club = Club.objects.get(pk=pk)
        except Club.DoesNotExist:
            return Response({"error": "Club not found."}, status=404)

        user_id = request.data.get("user_id")
        if not user_id:
            return Response({"error": "user_id is required."}, status=400)

        from users.models import User
        try:
            user = User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        # Enforce one-club-per-member rule
        existing = ClubMember.objects.filter(user=user).select_related("club").first()
        if existing:
            if existing.club_id == club.pk:
                return Response({"error": "User is already a member of this club."}, status=400)
            return Response(
                {"error": f"User is already a member of '{existing.club.name}'. A member can only belong to one club."},
                status=400,
            )

        member = ClubMember.objects.create(club=club, user=user)

        # Keep ClubMemberProfile in sync so the user can book on behalf of this club.
        from users.models import ClubMemberProfile
        ClubMemberProfile.objects.filter(user=user).update(club=club)

        return Response(ClubMemberSerializer(member).data, status=201)


class RemoveMemberView(APIView):
    authentication_classes = []
    permission_classes = []

    def delete(self, request, pk, user_id):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            club = Club.objects.get(pk=pk)
        except Club.DoesNotExist:
            return Response({"error": "Club not found."}, status=404)

        deleted, _ = ClubMember.objects.filter(club=club, user_id=user_id).delete()
        if not deleted:
            return Response({"error": "Member not found."}, status=404)

        # Clear profile FK if it was pointing to this club.
        from users.models import ClubMemberProfile
        ClubMemberProfile.objects.filter(user_id=user_id, club=club).update(club=None)

        return Response(status=204)


class BanClubView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            club = Club.objects.get(pk=pk)
        except Club.DoesNotExist:
            return Response({"error": "Club not found."}, status=404)

        reason = request.data.get("reason", "").strip()
        if not reason:
            return Response({"error": "Ban reason is required."}, status=400)

        from users.models import User
        try:
            banner = User.objects.get(pk=request.session["user_id"])
        except User.DoesNotExist:
            banner = None

        club.is_banned = True
        club.ban_reason = reason
        club.banned_at = timezone.now()
        club.banned_by = banner
        club.save()
        return Response(ClubSerializer(club, context={"request": request}).data)


class UnbanClubView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            club = Club.objects.get(pk=pk)
        except Club.DoesNotExist:
            return Response({"error": "Club not found."}, status=404)

        club.is_banned = False
        club.ban_reason = ""
        club.banned_at = None
        club.banned_by = None
        club.save()
        return Response(ClubSerializer(club, context={"request": request}).data)


class BannedClubListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        clubs = Club.objects.filter(is_banned=True)
        return Response(ClubSerializer(clubs, many=True, context={"request": request}).data)


class ClubBulkUploadView(APIView):
    authentication_classes = []
    permission_classes = []

    REQUIRED_COLUMNS = {"name"}

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        csv_file = request.FILES.get("file")
        if not csv_file:
            return Response({"error": "No file provided."}, status=400)
        try:
            content = csv_file.read().decode("utf-8")
        except Exception:
            return Response({"error": "Could not decode file."}, status=400)

        reader = csv.DictReader(io.StringIO(content))
        if not self.REQUIRED_COLUMNS.issubset(set(reader.fieldnames or [])):
            missing = self.REQUIRED_COLUMNS - set(reader.fieldnames or [])
            return Response({"error": f"Missing columns: {', '.join(missing)}"}, status=400)

        results = []
        for i, row in enumerate(reader, start=2):
            name = row.get("name", "").strip()
            if not name:
                results.append({"row": i, "status": "error", "errors": "Name is required"})
                continue
            if Club.objects.filter(name=name).exists():
                results.append({"row": i, "status": "error", "errors": f"Club '{name}' already exists"})
                continue
            try:
                Club.objects.create(
                    name=name,
                    description=row.get("description", "").strip(),
                )
                results.append({"row": i, "status": "created", "name": name})
            except Exception as e:
                results.append({"row": i, "status": "error", "errors": str(e)})

        return Response({"results": results})


class ClubCsvTemplateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="clubs_template.csv"'
        writer = csv.writer(response)
        writer.writerow(["name", "description"])
        writer.writerow(["Engineering Club", "Club for engineering students"])
        return response
