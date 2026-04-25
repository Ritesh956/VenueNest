from django.db import migrations, models
import django.core.validators
import proposals.models


class Migration(migrations.Migration):

    dependencies = [
        ("proposals", "0002_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="proposal",
            name="attachment",
            field=models.FileField(
                blank=True,
                null=True,
                upload_to=proposals.models.proposal_attachment_upload_path,
                validators=[django.core.validators.FileExtensionValidator(allowed_extensions=["pdf"])],
            ),
        ),
    ]
