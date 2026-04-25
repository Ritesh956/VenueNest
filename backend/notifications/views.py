from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import serializers
from .models import Notification, ImportantDashboardMessage
from users.models import User
from users.constants import Roles


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "is_read", "created_at"]


class NotificationListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        notifications = Notification.objects.filter(user_id=request.session["user_id"])
        return Response(NotificationSerializer(notifications, many=True).data)


class MarkNotificationReadView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request, pk):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        try:
            notification = Notification.objects.get(pk=pk, user_id=request.session["user_id"])
        except Notification.DoesNotExist:
            return Response({"error": "Notification not found."}, status=404)
        notification.is_read = True
        notification.save()
        return Response(NotificationSerializer(notification).data)


class ClearAllNotificationsView(APIView):
    authentication_classes = []
    permission_classes = []

    def delete(self, request):
        if not request.session.get("user_id"):
            return Response({"error": "Not authenticated."}, status=401)
        Notification.objects.filter(user_id=request.session["user_id"]).delete()
        return Response({"message": "All notifications cleared."})


class ImportantDashboardMessageSerializer(serializers.ModelSerializer):
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)

    class Meta:
        model = ImportantDashboardMessage
        fields = ["id", "title", "message", "priority", "priority_label", "created_at"]


class ImportantDashboardMessageAdminSerializer(serializers.ModelSerializer):
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = ImportantDashboardMessage
        fields = [
            "id",
            "title",
            "message",
            "priority",
            "priority_label",
            "is_active",
            "created_by_username",
            "created_at",
            "updated_at",
        ]


class ImportantDashboardMessageCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ImportantDashboardMessage
        fields = ["title", "message", "priority", "is_active"]


def _admin_user_from_session(request):
    user_id = request.session.get("user_id")
    if not user_id:
        return None, Response({"error": "Not authenticated."}, status=401)

    try:
        user = User.objects.select_related("role").get(pk=user_id)
    except User.DoesNotExist:
        return None, Response({"error": "User not found."}, status=404)

    if not user.role or user.role.name != Roles.ADMIN:
        return None, Response({"error": "Forbidden."}, status=403)

    return user, None


class ImportantDashboardMessageListView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        user_id = request.session.get("user_id")
        if not user_id:
            return Response({"error": "Not authenticated."}, status=401)

        try:
            user = User.objects.select_related("role").get(pk=user_id)
        except User.DoesNotExist:
            return Response({"error": "User not found."}, status=404)

        if not user.role or user.role.name != Roles.CLUB_MEMBER:
            return Response([])

        messages = ImportantDashboardMessage.objects.filter(is_active=True)
        return Response(ImportantDashboardMessageSerializer(messages, many=True).data)


class AdminImportantDashboardMessageView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        _, error_response = _admin_user_from_session(request)
        if error_response:
            return error_response

        messages = ImportantDashboardMessage.objects.select_related("created_by").all()
        return Response(ImportantDashboardMessageAdminSerializer(messages, many=True).data)

    def post(self, request):
        admin_user, error_response = _admin_user_from_session(request)
        if error_response:
            return error_response

        serializer = ImportantDashboardMessageCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=400)

        message = serializer.save(created_by=admin_user)
        return Response(ImportantDashboardMessageAdminSerializer(message).data, status=201)


class AdminImportantDashboardMessageDetailView(APIView):
    authentication_classes = []
    permission_classes = []

    def delete(self, request, pk):
        _, error_response = _admin_user_from_session(request)
        if error_response:
            return error_response

        try:
            message = ImportantDashboardMessage.objects.get(pk=pk)
        except ImportantDashboardMessage.DoesNotExist:
            return Response({"error": "Message not found."}, status=404)

        message.delete()
        return Response(status=204)
