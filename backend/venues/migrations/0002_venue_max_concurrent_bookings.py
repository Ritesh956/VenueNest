from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('venues', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='venue',
            name='max_concurrent_bookings',
            field=models.PositiveIntegerField(
                blank=True,
                null=True,
                help_text=(
                    "Max simultaneous bookings allowed at this venue. "
                    "Null = unlimited (use with allow_multiple_bookings=True). "
                    "1 = exclusive. N > 1 = up to N concurrent bookings."
                ),
            ),
        ),
    ]
