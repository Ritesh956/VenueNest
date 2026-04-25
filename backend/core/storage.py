from django.conf import settings
from storages.backends.s3boto3 import S3Boto3Storage


class MediaStorage(S3Boto3Storage):
    file_overwrite = False
    default_acl = getattr(settings, "AWS_DEFAULT_ACL", None)
    location = settings.S3_PREFIX
