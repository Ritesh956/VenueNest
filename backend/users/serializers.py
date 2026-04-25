from rest_framework import serializers
from .models import User, Role, Permission


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ["id", "action", "subject", "name", "description"]
        read_only_fields = ["name"]

    def validate(self, data):
        data["name"] = f"{data['subject']}.{data['action']}"
        return data


class RoleSerializer(serializers.ModelSerializer):
    permissions = PermissionSerializer(many=True, read_only=True)

    class Meta:
        model = Role
        fields = ["id", "name", "description", "permissions"]


class RoleMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = ["id", "name"]


class UserSerializer(serializers.ModelSerializer):
    role = RoleSerializer(read_only=True)
    profile_image = serializers.ImageField(read_only=True, use_url=True)
    role_id = serializers.PrimaryKeyRelatedField(
        queryset=Role.objects.all(), write_only=True, source="role",
        required=False, allow_null=True,
    )

    class Meta:
        model = User
        fields = [
            "id", "username", "name", "email",
            "registration_id", "profile_image", "role", "role_id",
            "is_active", "date_joined",
        ]
        read_only_fields = ["date_joined"]


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    role_id = serializers.PrimaryKeyRelatedField(
        queryset=Role.objects.all(), write_only=True, source="role",
        required=False, allow_null=True,
    )

    class Meta:
        model = User
        fields = ["username", "name", "email", "password", "registration_id", "role_id"]

    def validate_registration_id(self, value):
        # Store empty registration IDs as NULL to avoid unique collisions on "".
        if value is None:
            return None
        value = value.strip()
        return value or None

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=6)
    role = serializers.CharField()
    registration_id = serializers.CharField(required=False, allow_blank=True)
    # Profile-specific optional fields
    club_name = serializers.CharField(required=False, allow_blank=True)
    learner_id = serializers.CharField(required=False, allow_blank=True)
    reg_number = serializers.CharField(required=False, allow_blank=True)
    post = serializers.CharField(required=False, allow_blank=True)
    designation = serializers.CharField(required=False, allow_blank=True)
    department = serializers.CharField(required=False, allow_blank=True)
    emp_id = serializers.CharField(required=False, allow_blank=True)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=6)


class UpdateProfileSerializer(serializers.ModelSerializer):
    profile_image = serializers.ImageField(required=False, allow_null=True, use_url=True)

    class Meta:
        model = User
        fields = ["name", "email", "registration_id", "profile_image"]
