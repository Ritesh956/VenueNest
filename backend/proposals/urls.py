from django.urls import path
from .views import (
    ProposalListCreateView,
    ProposalDetailView,
    PendingProposalsView,
    AllProposalsView,
    ReviewProposalsView,
    ApproveProposalView,
    RejectProposalView,
    NearbyApprovedProposalsView,
    AdminDeleteApprovedProposalView,
)

urlpatterns = [
    path("proposals/", ProposalListCreateView.as_view()),
    path("proposals/pending/", PendingProposalsView.as_view()),
    path("proposals/all/", AllProposalsView.as_view()),
    path("proposals/review/", ReviewProposalsView.as_view()),
    path("proposals/create/", ProposalListCreateView.as_view()),  # alias for POST
    path("proposals/<int:pk>/", ProposalDetailView.as_view()),
    path("proposals/<int:pk>/approve/", ApproveProposalView.as_view()),
    path("proposals/<int:pk>/reject/", RejectProposalView.as_view()),
    path("proposals/<int:pk>/accepted-window/", NearbyApprovedProposalsView.as_view()),
    path("proposals/<int:pk>/delete-approved/", AdminDeleteApprovedProposalView.as_view()),
]
