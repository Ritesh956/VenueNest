import csv
import io

from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .models import Venue, BlockedPeriod, VenueBlockedPeriod
from .serializers import VenueSerializer, BlockedPeriodSerializer, VenueBlockedPeriodSerializer
from users.constants import Roles


class VenueListCreateView(APIView):
    authentication_classes = []
    permission_classes = []
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        venues = Venue.objects.all()
        return Response(VenueSerializer(venues, many=True, context={"request": request}).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        serializer = VenueSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        venue = serializer.save()
        return Response(VenueSerializer(venue, context={"request": request}).data, status=201)


class VenueDetailView(APIView):
    authentication_classes = []
    permission_classes = []
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get(self, pk):
        try:
            return Venue.objects.get(pk=pk)
        except Venue.DoesNotExist:
            return None

    def get(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        venue = self._get(pk)
        if not venue:
            return Response({"error": "Venue not found."}, status=404)
        return Response(VenueSerializer(venue, context={"request": request}).data)

    def put(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        venue = self._get(pk)
        if not venue:
            return Response({"error": "Venue not found."}, status=404)
        serializer = VenueSerializer(venue, data=request.data, partial=True, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        venue = self._get(pk)
        if not venue:
            return Response({"error": "Venue not found."}, status=404)
        venue.delete()
        return Response(status=204)


class VenueBulkUploadView(APIView):
    authentication_classes = []
    permission_classes = []

    REQUIRED_COLUMNS = {"name", "address", "capacity", "description"}

    def _parse_bool(self, val):
        return str(val).lower().strip() in ("true", "yes", "1", "y")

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
            if Venue.objects.filter(name=name).exists():
                results.append({"row": i, "status": "error", "errors": f"Venue '{name}' already exists"})
                continue
            try:
                Venue.objects.create(
                    name=name,
                    address=row.get("address", "").strip(),
                    description=row.get("description", "").strip(),
                    capacity=int(row.get("capacity", 0)),
                    is_outdoor=self._parse_bool(row.get("is_outdoor", "")),
                    allow_multiple_bookings=self._parse_bool(row.get("allow_multiple_bookings", "")),
                    max_concurrent_bookings=int(row["max_concurrent_bookings"]) if row.get("max_concurrent_bookings", "").strip() else None,
                )
                results.append({"row": i, "status": "success", "name": name})
            except Exception as e:
                results.append({"row": i, "status": "error", "errors": str(e)})

        return Response({"results": results})


class VenueCsvTemplateView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="venues_template.csv"'
        writer = csv.writer(response)
        writer.writerow(["name", "address", "capacity", "description", "is_outdoor", "allow_multiple_bookings", "max_concurrent_bookings"])
        writer.writerow(["Seminar Hall A", "Block 1, Ground Floor", "100", "Air-conditioned seminar hall", "false", "false", ""])
        writer.writerow(["Open Ground", "Main Campus", "500", "Open sports/event ground", "true", "true", "3"])
        return response


# ── Blocked Periods ──────────────────────────────────────────────────────────

class BlockedPeriodListCreateView(APIView):
    authentication_classes = []
    permission_classes = []

    _ALLOWED_ROLES = {Roles.ADMIN, Roles.STUDENT_COUNCIL, Roles.STUDENT_WELFARE}

    def _has_access(self, request):
        return request.session.get("role") in self._ALLOWED_ROLES

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if not self._has_access(request):
            return Response({"error": "Forbidden."}, status=403)
        periods = BlockedPeriod.objects.all()
        return Response(BlockedPeriodSerializer(periods, many=True).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if not self._has_access(request):
            return Response({"error": "Forbidden."}, status=403)
        serializer = BlockedPeriodSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        period = serializer.save()
        return Response(BlockedPeriodSerializer(period).data, status=201)


class BlockedPeriodDeleteView(APIView):
    authentication_classes = []
    permission_classes = []

    _ALLOWED_ROLES = {Roles.ADMIN, Roles.STUDENT_COUNCIL, Roles.STUDENT_WELFARE}

    def _has_access(self, request):
        return request.session.get("role") in self._ALLOWED_ROLES

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if not self._has_access(request):
            return Response({"error": "Forbidden."}, status=403)
        try:
            period = BlockedPeriod.objects.get(pk=pk)
        except BlockedPeriod.DoesNotExist:
            return Response({"error": "Not found."}, status=404)
        period.delete()
        return Response(status=204)


class VenueBlockedPeriodListCreateView(APIView):
    authentication_classes = []
    permission_classes = []

    _ALLOWED_ROLES = {Roles.ADMIN, Roles.STUDENT_COUNCIL, Roles.STUDENT_WELFARE}

    def _has_access(self, request):
        return request.session.get("role") in self._ALLOWED_ROLES

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if not self._has_access(request):
            return Response({"error": "Forbidden."}, status=403)
        periods = VenueBlockedPeriod.objects.select_related("venue").all()
        return Response(VenueBlockedPeriodSerializer(periods, many=True).data)

    def post(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if not self._has_access(request):
            return Response({"error": "Forbidden."}, status=403)
        serializer = VenueBlockedPeriodSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)
        period = serializer.save()
        return Response(VenueBlockedPeriodSerializer(period).data, status=201)


class VenueBlockedPeriodDeleteView(APIView):
    authentication_classes = []
    permission_classes = []

    _ALLOWED_ROLES = {Roles.ADMIN, Roles.STUDENT_COUNCIL, Roles.STUDENT_WELFARE}

    def _has_access(self, request):
        return request.session.get("role") in self._ALLOWED_ROLES

    def delete(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        if not self._has_access(request):
            return Response({"error": "Forbidden."}, status=403)
        try:
            period = VenueBlockedPeriod.objects.get(pk=pk)
        except VenueBlockedPeriod.DoesNotExist:
            return Response({"error": "Not found."}, status=404)
        period.delete()
        return Response(status=204)
