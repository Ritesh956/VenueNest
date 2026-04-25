'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { proposalService, Proposal, ProposalWindowResponse } from '@/services/proposalService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { formatDateIST, formatTimeIST, formatFullDateIST } from '@/lib/dateUtils';
import { DateCard, TimeHighlight } from '@/components/DateCard';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const STATUS_LABELS: Record<number, string> = { 0: 'Pending', 1: 'Approved', 2: 'Rejected' };

const STATUS_FILTERS = [
  { label: 'All', value: null },
  { label: 'Pending', value: 0 },
  { label: 'Approved', value: 1 },
  { label: 'Rejected', value: 2 },
];

function getStatusColor(status: number): string {
  switch (status) {
    case 0: return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    case 1: return 'bg-green-100 text-green-800 border-green-300';
    case 2: return 'bg-red-100 text-red-800 border-red-300';
    default: return 'bg-gray-100 text-gray-800 border-gray-300';
  }
}

function AllProposalsPageContent() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [proposalForms, setProposalForms] = useState<{ [key: number]: { comment: string; isSubmitting: boolean } }>({});
  const [acceptedWindowByProposalId, setAcceptedWindowByProposalId] = useState<Record<number, ProposalWindowResponse | null>>({});
  const [acceptedWindowLoadingByProposalId, setAcceptedWindowLoadingByProposalId] = useState<Record<number, boolean>>({});
  const [acceptedWindowErrorByProposalId, setAcceptedWindowErrorByProposalId] = useState<Record<number, boolean>>({});
  const [scheduledEventsModalOpen, setScheduledEventsModalOpen] = useState<number | null>(null);

  const roleName = getRoleName(user?.role);
  const isAdmin = roleName === 'Admin';

  useEffect(() => {
    if (user && roleName !== 'Admin' && roleName !== 'StudentWelfare') {
      router.push('/dashboard');
      return;
    }
    if (!user) return;

    const fetch = async () => {
      try {
        setIsLoading(true);
        const data = await proposalService.getReviewProposals();
        setProposals(data);
      } catch {
        addToast('error', 'Failed to Load', 'Could not load proposals. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    fetch();
  }, [user, roleName, addToast, router]);

  const handleApprove = async (id: number) => {
    const formState = proposalForms[id];
    setProposalForms(prev => ({
      ...prev,
      [id]: { comment: prev[id]?.comment ?? '', isSubmitting: true },
    }));
    try {
      const updated = await proposalService.approveProposal(id, formState?.comment ?? '');
      setProposals(prev => prev.map(p => p.id === id ? updated : p));
      addToast('success', 'Approved', 'Proposal has been approved.');
      setExpandedId(null);
    } catch {
      addToast('error', 'Failed', 'Could not approve proposal.');
    } finally {
      setProposalForms(prev => ({
        ...prev,
        [id]: { comment: prev[id]?.comment ?? '', isSubmitting: false },
      }));
    }
  };

  const handleReject = async (id: number) => {
    const comment = proposalForms[id]?.comment ?? '';
    if (!comment.trim()) {
      addToast('error', 'Reason Required', 'Please enter a rejection reason.');
      return;
    }
    setProposalForms(prev => ({
      ...prev,
      [id]: { comment: prev[id]?.comment ?? '', isSubmitting: true },
    }));
    try {
      const updated = await proposalService.rejectProposal(id, comment.trim());
      setProposals(prev => prev.map(p => p.id === id ? updated : p));
      addToast('success', 'Rejected', 'Proposal has been rejected.');
      setExpandedId(null);
      setProposalForms(prev => ({
        ...prev,
        [id]: { comment: '', isSubmitting: false },
      }));
    } catch {
      addToast('error', 'Failed', 'Could not reject proposal.');
    } finally {
      setProposalForms(prev => ({
        ...prev,
        [id]: { comment: prev[id]?.comment ?? '', isSubmitting: false },
      }));
    }
  };

  const handleDeleteApprovedProposal = async (id: number) => {
    const confirmed = window.confirm('Delete this approved proposal permanently? This cannot be undone.');
    if (!confirmed) return;

    try {
      await proposalService.deleteApprovedProposal(id);
      setProposals(prev => prev.filter(item => item.id !== id));
      addToast('success', 'Proposal Deleted', 'Approved proposal was permanently deleted from the system.');
      if (expandedId === id) {
        setExpandedId(null);
      }
    } catch (error) {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      addToast('error', 'Delete Failed', message || 'Could not permanently delete proposal.');
    }
  };

  const filtered = proposals.filter(p => {
    if (statusFilter !== null && p.status !== statusFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.user_username.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.user_club_name?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

  const countWithoutStatus = (status: number | null) =>
    proposals.filter(p => {
      if (!searchQuery) return status === null || p.status === status;
      const q = searchQuery.toLowerCase();
      const matches = p.name.toLowerCase().includes(q)
        || p.user_username.toLowerCase().includes(q)
        || p.description.toLowerCase().includes(q)
        || (p.user_club_name?.toLowerCase().includes(q) ?? false);
      return matches && (status === null || p.status === status);
    }).length;

  const loadAcceptedWindow = async (proposalId: number) => {
    if (acceptedWindowByProposalId[proposalId] || acceptedWindowLoadingByProposalId[proposalId]) return;
    setAcceptedWindowLoadingByProposalId(prev => ({ ...prev, [proposalId]: true }));
    try {
      const data = await proposalService.getAcceptedWindow(proposalId);
      setAcceptedWindowByProposalId(prev => ({ ...prev, [proposalId]: data }));
      setAcceptedWindowErrorByProposalId(prev => ({ ...prev, [proposalId]: false }));
    } catch {
      setAcceptedWindowByProposalId(prev => ({ ...prev, [proposalId]: null }));
      setAcceptedWindowErrorByProposalId(prev => ({ ...prev, [proposalId]: true }));
    } finally {
      setAcceptedWindowLoadingByProposalId(prev => ({ ...prev, [proposalId]: false }));
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        {/* Header */}
        <header className="bg-white dark:bg-gray-900 shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-3xl font-bold text-gray-800 dark:text-white">All Proposals</h1>
                <p className="text-gray-600 dark:text-gray-400">Review and manage all event proposals</p>
              </div>
              <Link href="/dashboard" className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors">
                Dashboard
              </Link>
            </div>
          </div>
        </header>

        {/* Search */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <input
            type="text"
            placeholder="Search by name, requester, or description..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="flex gap-2 flex-wrap">
            {STATUS_FILTERS.map(({ label, value }) => (
              <button
                key={label}
                onClick={() => setStatusFilter(value)}
                className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
                  statusFilter === value
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400'
                }`}
              >
                {label}
                {!isLoading && (
                  <span className="ml-1 text-xs opacity-75">({countWithoutStatus(value)})</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-lg text-gray-600 dark:text-gray-400">Loading proposals...</div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-gray-900 rounded-lg shadow">
              <p className="text-gray-600 dark:text-gray-400">No proposals found.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map(proposal => (
                <div key={proposal.id} className="bg-white dark:bg-gray-900 rounded-lg shadow-md overflow-hidden">
                  {/* Card header — always visible */}
                  <div
                    className="p-6 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    onClick={() => {
                      const willExpand = expandedId !== proposal.id;
                      setExpandedId(willExpand ? proposal.id : null);
                      if (willExpand && proposal.status === 0) {
                        loadAcceptedWindow(proposal.id);
                      }
                    }}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-semibold text-gray-800 dark:text-white">{proposal.name}</h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                          By <span className="font-medium text-gray-700 dark:text-gray-200">{proposal.user_username}</span>
                          {proposal.user_club_name && (
                            <span className="ml-2">· Club: <span className="font-medium text-gray-700 dark:text-gray-200">{proposal.user_club_name}</span></span>
                          )}
                          {proposal.created_at && (
                            <span className="ml-2">· 
                              <span className="inline-flex items-center gap-1 ml-1 px-2.5 py-0.5 bg-white dark:bg-gray-900 rounded-full border border-gray-200 dark:border-gray-700">
                                <span className="text-xs text-gray-500 dark:text-gray-400">Created</span>
                                <span className="text-xs font-medium text-gray-700 dark:text-gray-200">{formatDateIST(proposal.created_at)}</span>
                              </span>
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 ml-4">
                        <span className={`px-3 py-1 rounded-full border text-sm font-medium ${getStatusColor(proposal.status)}`}>
                          {STATUS_LABELS[proposal.status]}
                        </span>
                        <span className="text-gray-400 dark:text-gray-500 text-sm">{expandedId === proposal.id ? '▲' : '▼'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Expanded detail */}
                  {expandedId === proposal.id && (
                    <div className="border-t border-gray-100 dark:border-gray-800 px-6 pb-6 pt-4 space-y-4">
                          {/* Cute Requested Date Highlight */}
                          <div>
                            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2">📅 Requested Date & Time</p>
                            <TimeHighlight date={proposal.requested_date} showDate={true} />
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                              <span className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase block mb-1">Duration</span>
                              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{proposal.duration_in_minutes}</p>
                              <p className="text-xs text-gray-500 dark:text-gray-400">minutes</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                              <span className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase block mb-1">Attendees</span>
                              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{proposal.attendees}</p>
                              <p className="text-xs text-gray-500 dark:text-gray-400">people</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                              <span className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase block mb-1">Status</span>
                              <p className="text-sm font-bold text-gray-900 dark:text-gray-100">{STATUS_LABELS[proposal.status]}</p>
                              {proposal.created_at && <DateCard date={proposal.created_at} variant="compact" icon="calendar" showTime={false} />}
                            </div>
                          </div>

                      <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase mb-1">Description</p>
                        <p className="text-sm text-gray-700 dark:text-gray-200">{proposal.description}</p>
                      </div>

                      {proposal.attachment_url && (
                        <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">
                          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase mb-2">Attached PDF</p>
                          <div className="flex flex-wrap gap-3">
                            <a
                              href={proposal.attachment_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-medium text-blue-700 hover:text-blue-800 underline"
                            >
                              View PDF
                            </a>
                            <a
                              href={proposal.attachment_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              className="text-sm font-medium text-blue-700 hover:text-blue-800 underline"
                            >
                              Download PDF
                            </a>
                          </div>
                        </div>
                      )}

                      {proposal.rejection_reason && (
                        <div className={`p-3 rounded border ${proposal.status === 2 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                          <p className={`text-xs font-medium uppercase mb-1 ${proposal.status === 2 ? 'text-red-600' : 'text-green-700'}`}>
                            Reviewer Comment
                          </p>
                          <p className={`text-sm ${proposal.status === 2 ? 'text-red-700' : 'text-green-700'}`}>{proposal.rejection_reason}</p>
                        </div>
                      )}

                      {proposal.status === 0 && (
                        <div>
                          <button
                            onClick={() => {
                              setScheduledEventsModalOpen(proposal.id);
                              loadAcceptedWindow(proposal.id);
                            }}
                            className="w-full px-4 py-3 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium rounded-lg border border-blue-200 transition-colors"
                          >
                            View Scheduled Events (2-week Window)
                          </button>
                        </div>
                      )}

                      {/* Actions — only for pending proposals */}
                      {proposal.status === 0 && (
                        <div className="flex flex-col gap-3 pt-2">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">
                              Comments
                              <span className="text-xs font-normal text-gray-500 dark:text-gray-400 ml-1">(required for rejection, optional for approval)</span>
                            </label>
                            <textarea
                              value={proposalForms[proposal.id]?.comment || ''}
                              onChange={e => setProposalForms(prev => ({
                                ...prev,
                                [proposal.id]: { comment: e.target.value, isSubmitting: prev[proposal.id]?.isSubmitting ?? false },
                              }))}
                              placeholder="Add a comment for approval/rejection..."
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                              disabled={proposalForms[proposal.id]?.isSubmitting}
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleApprove(proposal.id)}
                              disabled={proposalForms[proposal.id]?.isSubmitting}
                              className="px-5 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
                            >
                              {proposalForms[proposal.id]?.isSubmitting ? 'Approving...' : 'Approve'}
                            </button>
                            <button
                              onClick={() => handleReject(proposal.id)}
                              disabled={proposalForms[proposal.id]?.isSubmitting}
                              className="px-5 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                            >
                              {proposalForms[proposal.id]?.isSubmitting ? 'Rejecting...' : 'Reject'}
                            </button>
                          </div>
                        </div>
                      )}

                      {isAdmin && (
                        <div className="pt-2 flex justify-end">
                          <button
                            onClick={() => handleDeleteApprovedProposal(proposal.id)}
                            className="px-5 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
                          >
                            Delete Permanently
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Scheduled Events Modal */}
        {scheduledEventsModalOpen && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-gray-900 rounded-lg max-w-2xl w-full max-h-96 overflow-y-auto shadow-lg">
              {/* Modal Header */}
              <div className="sticky top-0 bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900 px-6 py-4 flex justify-between items-center">
                <h2 className="text-lg font-bold text-blue-900">Scheduled Events in 2-week Window</h2>
                <button
                  onClick={() => setScheduledEventsModalOpen(null)}
                  className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 text-2xl leading-none"
                >
                  ×
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6">
                {acceptedWindowLoadingByProposalId[scheduledEventsModalOpen] ? (
                  <p className="text-sm text-blue-700">Checking nearby accepted proposals...</p>
                ) : acceptedWindowErrorByProposalId[scheduledEventsModalOpen] ? (
                  <p className="text-sm text-red-700">Could not check nearby scheduled events right now. Please try again.</p>
                ) : acceptedWindowByProposalId[scheduledEventsModalOpen]?.accepted_proposals && acceptedWindowByProposalId[scheduledEventsModalOpen]!.accepted_proposals.length > 0 ? (
                  <div className="space-y-3">
                    {acceptedWindowByProposalId[scheduledEventsModalOpen]!.accepted_proposals.map((accepted) => (
                      <div key={accepted.id} className="p-4 bg-white dark:bg-gray-900 rounded-lg border border-blue-200 dark:border-blue-900 shadow-sm hover:shadow-md transition-shadow">
                        <p className="text-sm font-bold text-gray-800 dark:text-gray-100">{accepted.name}</p>
                        <p className="text-xs text-blue-700 font-medium mt-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 rounded">
                            {formatDateIST(accepted.requested_date)} • {formatTimeIST(accepted.requested_date)}
                          </span>
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                          {accepted.duration_in_minutes} min • {accepted.attendees} attendees
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          By {accepted.user_username}{accepted.user_club_name ? ` (${accepted.user_club_name})` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <p className="text-sm text-blue-700 font-medium">No conflicting events found</p>
                    <p className="text-xs text-blue-600 mt-1">Clear 2-week window around your requested date</p>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="border-t bg-gray-50 px-6 py-4">
                <button
                  onClick={() => setScheduledEventsModalOpen(null)}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

export default function AllProposalsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <AllProposalsPageContent />
    </Suspense>
  );
}
