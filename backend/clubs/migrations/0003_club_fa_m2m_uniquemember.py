from django.conf import settings
import django.db.models.deletion
from django.db import migrations, models


def deduplicate_club_members(apps, schema_editor):
    ClubMember = apps.get_model('clubs', 'ClubMember')
    seen = set()
    for member in ClubMember.objects.order_by('id'):
        if member.user_id in seen:
            member.delete()
        else:
            seen.add(member.user_id)


class Migration(migrations.Migration):

    dependencies = [
        ('clubs', '0002_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # 1. Add the new M2M faculty_advisors field
        migrations.AddField(
            model_name='club',
            name='faculty_advisors',
            field=models.ManyToManyField(
                blank=True,
                related_name='advised_clubs',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        # 2. Remove the old faculty_advisor FK
        migrations.RemoveField(
            model_name='club',
            name='faculty_advisor',
        ),
        # 3. Remove old unique_together on ClubMember
        migrations.AlterUniqueTogether(
            name='clubmember',
            unique_together=set(),
        ),
        # 3b. Deduplicate ClubMember rows before adding unique constraint
        migrations.RunPython(deduplicate_club_members, migrations.RunPython.noop),
        # 4. Make ClubMember.user unique (one member → one club)
        migrations.AlterField(
            model_name='clubmember',
            name='user',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name='club_memberships',
                to=settings.AUTH_USER_MODEL,
                unique=True,
            ),
        ),
    ]
