from .models import Notification


def create_notification(user, title, message):
    """
    Create a notification for a user.
    Imported and used by bookings approval/rejection/cancellation flows.
    """
    return Notification.objects.create(user=user, title=title, message=message)
