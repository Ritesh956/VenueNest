import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")
django.setup()

from django.contrib.auth import get_user_model
from users.models import (
    Role, ClubMemberProfile, FacultyAdvisorProfile, StudentCouncilProfile,
    StudentWelfareProfile, AdministrationProfile, SecurityHeadProfile,
    NCCProfile, PlacementProfile
)
from clubs.models import Club
from venues.models import Venue

User = get_user_model()

def run():
    print("Seeding remote database...")
    
    # 1. Create Roles
    roles = [
        "Club Member", "Faculty Advisor", "Student Council", 
        "Student Welfare", "Administration", "Security Head", 
        "NCC", "Placement"
    ]
    role_objs = {}
    for r in roles:
        obj, _ = Role.objects.get_or_create(name=r)
        role_objs[r] = obj

    # 2. Create Superuser (Admin)
    if not User.objects.filter(username="admin").exists():
        User.objects.create_superuser("admin", "admin@venuenest.com", "admin123")
        print("Created superuser 'admin' (password: admin123)")

    # 3. Create Sample Venues
    venues = [
        {"name": "Library Auditorium", "capacity": 250, "is_outdoor": False},
        {"name": "Main Ground", "capacity": 5000, "is_outdoor": True},
        {"name": "Innovation Center", "capacity": 100, "is_outdoor": False},
        {"name": "Food Court Stage", "capacity": 300, "is_outdoor": True},
    ]
    for v in venues:
        Venue.objects.get_or_create(
            name=v["name"], 
            defaults={"capacity": v["capacity"], "is_outdoor": v["is_outdoor"]}
        )
    print("Created sample venues")

    # 4. Create Sample Clubs
    tech_club, _ = Club.objects.get_or_create(name="Tech Club", defaults={"description": "The official Tech Club."})
    art_club, _ = Club.objects.get_or_create(name="Art & Culture Club", defaults={"description": "Creative minds."})
    print("Created sample clubs")

    # 5. Create Users for each Role
    for role_name, role_obj in role_objs.items():
        username = role_name.lower().replace(" ", "_")
        
        # Skip if user already exists
        if User.objects.filter(username=username).exists():
            continue
            
        user = User.objects.create_user(
            username=username, 
            email=f"{username}@venuenest.com", 
            password="password123",
            role=role_obj
        )
        print(f"Created user '{username}' (password: password123)")

        # Create corresponding profile
        if role_name == "Club Member":
            ClubMemberProfile.objects.create(user=user, club=tech_club, reg_number="210905000")
        elif role_name == "Faculty Advisor":
            FacultyAdvisorProfile.objects.create(user=user, designation="Associate Professor")
        elif role_name == "Student Council":
            StudentCouncilProfile.objects.create(user=user, designation="President")
        elif role_name == "Student Welfare":
            StudentWelfareProfile.objects.create(user=user, designation="Welfare Director")
        elif role_name == "Administration":
            AdministrationProfile.objects.create(user=user, designation="Registrar")
        elif role_name == "Security Head":
            SecurityHeadProfile.objects.create(user=user, designation="Chief Security Officer")
        elif role_name == "NCC":
            NCCProfile.objects.create(user=user, designation="Commander")
        elif role_name == "Placement":
            PlacementProfile.objects.create(user=user, designation="Placement Coordinator")

    print("Seeding complete!")

if __name__ == "__main__":
    run()
