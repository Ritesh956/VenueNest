from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("bookings", "0005_venuebooking_audio_visual_required_and_more"),
    ]

    operations = [
        migrations.AlterField(
            model_name="venuebooking",
            name="requester_type",
            field=models.CharField(
                choices=[
                    ("club", "Club"),
                    ("ncc", "NCC"),
                    ("placement", "Placement"),
                    ("student_welfare", "Student Welfare"),
                    ("student_council", "Student Council"),
                    ("administration", "Administration"),
                    ("security_head", "Security Head"),
                ],
                max_length=20,
            ),
        ),
    ]
