'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { Printer } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, VenueBooking } from '@/services/bookingService';
import { venueService, Venue } from '@/services/venueService';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/hooks/useAuth';
import { formatFullDateIST, formatDateIST, formatDateRange } from '@/lib/dateUtils';
import { CheckCircle2, RefreshCw, Circle, XCircle } from 'lucide-react';

interface ApprovalFormState {
  bookingId: number;
  comments: string;
  isSubmitting: boolean;
}

const ApprovalTimeline = ({ booking }: { booking: VenueBooking }) => {
  const stages = booking.workflow || [];
  const currentStage = booking.approval_stage || 0;

  // Create a map of stage rejections, approvals, and comments from approvals
  const rejectedStages = new Set<number>();
  const approvedStages = new Set<number>();
  const stageComments = new Map<number, string>();
  booking.approvals?.forEach((approval) => {
    if (approval.status === 2) { // 2 = rejected
      rejectedStages.add(approval.stage);
    } else if (approval.status === 1) { // 1 = approved
      approvedStages.add(approval.stage);
    }
    if (approval.comments) {
      stageComments.set(approval.stage, approval.comments);
    }
  });

  // Map stages to their approval status
  const stageStatuses = stages.map((stage, index) => {
    if (rejectedStages.has(index)) {
      return { name: stage, status: 'rejected', comment: stageComments.get(index) };
    } else if (approvedStages.has(index)) {
      return { name: stage, status: 'approved', comment: stageComments.get(index) };
    } else if (index < currentStage) {
      return { name: stage, status: 'approved', comment: stageComments.get(index) };
    } else if (index === currentStage) {
      return { name: stage, status: 'pending', comment: stageComments.get(index) };
    } else {
      return { name: stage, status: 'upcoming', comment: undefined };
    }
  });

  return (
    <div className="mt-4 pt-4 border-t border-gray-100">
      <p className="text-xs text-gray-500 font-medium mb-4">Approval Timeline</p>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {stageStatuses.map((stage, index) => (
          <div key={index} className="flex flex-col items-center">
            {/* Stage Circle */}
            <div className="flex items-center justify-center mb-2 relative z-10">
              {stage.status === 'approved' ? (
                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0 border-2 border-emerald-50">
                  <CheckCircle2 size={16} className="text-emerald-600" strokeWidth={3} />
                </div>
              ) : stage.status === 'rejected' ? (
                <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0 border-2 border-red-50">
                  <XCircle size={16} className="text-red-600" strokeWidth={3} />
                </div>
              ) : stage.status === 'pending' ? (
                <div className="w-8 h-8 rounded-full bg-yellow-100 flex items-center justify-center flex-shrink-0 border-2 border-yellow-50">
                  <RefreshCw size={16} className="text-yellow-600 animate-spin" strokeWidth={3} />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 border-2 border-gray-50">
                  <Circle size={16} className="text-gray-400" strokeWidth={2} />
                </div>
              )}
            </div>
            {/* Stage Label and Comment */}
            <p className="text-xs font-medium text-gray-700 text-center leading-tight break-words max-w-full">
              {stage.name}
            </p>
            {stage.comment && (
              <p className="text-xs text-gray-500 text-center leading-tight break-words mt-1 line-clamp-2">
                {stage.comment}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};


export default function ApprovalsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedBookingId, setExpandedBookingId] = useState<number | null>(null);
  const [approvalForms, setApprovalForms] = useState<{ [key: number]: ApprovalFormState }>({});
  const [editingVenueBookingId, setEditingVenueBookingId] = useState<number | null>(null);
  const [selectedVenueId, setSelectedVenueId] = useState<number | ''>('');
  const [changeReason, setChangeReason] = useState('');
  const [isChangingVenue, setIsChangingVenue] = useState(false);

  // Equipment revision state
  const [revisionBookingId, setRevisionBookingId] = useState<number | null>(null);
  const [revisionReason, setRevisionReason] = useState('');
  const [isRequestingRevision, setIsRequestingRevision] = useState(false);

  const roleName = typeof user?.role === 'string' ? user.role : user?.role?.name || '';
  const canChangeVenue = roleName === 'Admin' || roleName === 'StudentCouncil';
  const isFinalReviewer = roleName === 'Administration' || roleName === 'SecurityHead' || roleName === 'Admin';

  const printBookingReport = (booking: VenueBooking) => {
    const printWindow = window.open('', '_blank', 'width=960,height=800');
    if (!printWindow) {
      addToast('error', 'Print Blocked', 'Please allow pop-ups to print the report.');
      return;
    }

    const faApproval = booking.approvals?.find((a) => a.stage === 0);

    const equipmentRows = [
      { label: 'Banners', value: booking.banners_required },
      { label: 'Posters', value: booking.posters_required },
      { label: 'Display Boards', value: booking.display_boards_required },
      { label: 'Information Desk', value: booking.information_desk_required },
      { label: 'Audio / Visual', value: booking.audio_visual_required },
    ]
      .map(
        ({ label, value }) =>
          `<tr><td>${label}</td><td>${value > 0 ? `<strong>${value}</strong>` : '<span style="color:#9ca3af">0</span>'}</td></tr>`,
      )
      .join('');

    const approvalRows =
      booking.approvals && booking.approvals.length > 0
        ? booking.approvals
            .map(
              (a) =>
                `<tr>
                  <td>Stage ${a.stage}</td>
                  <td>${booking.workflow?.[a.stage] ?? '—'}</td>
                  <td>${a.approver_username}</td>
                  <td class="status-${a.status === 1 ? 'approved' : a.status === 2 ? 'rejected' : 'pending'}">${a.status_display}</td>
                  <td>${a.approval_date ? new Date(a.approval_date).toLocaleString() : '—'}</td>
                  <td>${a.comments ? a.comments : '—'}</td>
                </tr>`,
            )
            .join('')
        : '<tr><td colspan="6" style="text-align:center;color:#9ca3af">No approvals recorded yet</td></tr>';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Booking #${booking.id} — ${booking.purpose}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #111827; background: #fff; padding: 36px 40px; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
    .page-header h1 { font-size: 22px; font-weight: 700; color: #1e3a5f; }
    .page-header .meta { font-size: 11px; color: #6b7280; margin-top: 4px; }
    .brand { text-align: right; }
    .brand .name { font-size: 15px; font-weight: 700; color: #1e3a5f; }
    .brand .sub { font-size: 10px; color: #9ca3af; margin-top: 2px; }
    .divider { border: none; border-top: 2px solid #e5e7eb; margin: 16px 0; }
    .section { margin-bottom: 20px; }
    .section-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #6b7280; margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px solid #f3f4f6; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 7px 10px; border: 1px solid #e5e7eb; font-size: 12px; vertical-align: top; }
    .kv-table td:first-child { font-weight: 600; background: #f9fafb; width: 36%; }
    .hist-table thead td { font-weight: 700; background: #f3f4f6; }
    .badge { display: inline-block; padding: 2px 9px; border-radius: 10px; font-size: 11px; font-weight: 600; }
    .badge-approved { background: #d1fae5; color: #065f46; }
    .badge-pending  { background: #fef3c7; color: #92400e; }
    .badge-rejected { background: #fee2e2; color: #991b1b; }
    .status-approved { color: #065f46; font-weight: 600; }
    .status-pending  { color: #92400e; font-weight: 600; }
    .status-rejected { color: #991b1b; font-weight: 600; }
    .status-upcoming { color: #9ca3af; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e5e7eb; font-size: 10px; color: #9ca3af; }
    @media print { body { padding: 10mm 12mm; } @page { margin: 8mm; } }
  </style>
</head>
<body>
  <div class="page-header">
    <div>
      <h1>${booking.purpose}</h1>
      <p class="meta">
        Booking&nbsp;#${booking.id}&nbsp;&nbsp;•&nbsp;&nbsp;
        <span class="badge badge-${booking.status === 1 ? 'approved' : booking.status === 2 ? 'rejected' : 'pending'}">${booking.status_display}</span>
      </p>
    </div>
    <div class="brand">
      <p class="name">VenueNest</p>
      <p class="sub">Room Booking System</p>
      <p class="sub">Printed: ${new Date().toLocaleString()}</p>
    </div>
  </div>
  <hr class="divider" />

  <div class="section">
    <p class="section-title">Event Details</p>
    <table class="kv-table">
      <tr><td>Purpose</td><td>${booking.purpose}</td></tr>
      ${booking.description ? `<tr><td>Description</td><td>${booking.description}</td></tr>` : ''}
      <tr><td>Event Type</td><td>${booking.event_type_display}</td></tr>
      <tr><td>Submitted By</td><td>${booking.requester_username}</td></tr>
      ${booking.proposal_name ? `<tr><td>Linked Proposal</td><td>${booking.proposal_name}</td></tr>` : ''}
    </table>
  </div>

  <div class="section">
    <p class="section-title">Date &amp; Time</p>
    <table class="kv-table">
      <tr><td>Start Date</td><td>${formatFullDateIST(booking.date)}</td></tr>
      <tr><td>End Date</td><td>${formatFullDateIST(booking.end_date)}</td></tr>
      <tr><td>Time</td><td>${booking.start_time} – ${booking.end_time}</td></tr>
      <tr><td>Expected Attendees</td><td>${booking.attendees}</td></tr>
    </table>
  </div>

  <div class="section">
    <p class="section-title">Venue</p>
    <table class="kv-table">
      <tr><td>Venue</td><td>${booking.venue_name}</td></tr>
    </table>
  </div>

  ${booking.club_name ? `
  <div class="section">
    <p class="section-title">Club &amp; Faculty Advisor</p>
    <table class="kv-table">
      <tr><td>Club</td><td>${booking.club_name}</td></tr>
      <tr>
        <td>Faculty Advisor</td>
        <td>${faApproval
          ? `${faApproval.approver_username} &nbsp;<span class="badge badge-${faApproval.status === 1 ? 'approved' : faApproval.status === 2 ? 'rejected' : 'pending'}">${faApproval.status_display}</span>`
          : '<span style="color:#9ca3af">Not yet acted</span>'
        }</td>
      </tr>
    </table>
  </div>` : ''}

  <div class="section">
    <p class="section-title">Equipment Requirements</p>
    <table class="kv-table">
      ${equipmentRows}
      ${booking.other_equipment ? `<tr><td>Other Equipment</td><td>${booking.other_equipment}</td></tr>` : '<tr><td>Other Equipment</td><td><span style="color:#9ca3af">None</span></td></tr>'}
    </table>
  </div>

  <div class="section">
    <p class="section-title">Approval History &amp; Stakeholders</p>
    <table class="hist-table">
      <thead><tr><td>Stage</td><td>Role</td><td>Approver</td><td>Decision</td><td>Date</td><td>Comments</td></tr></thead>
      <tbody>${approvalRows}</tbody>
    </table>
  </div>

  <div class="footer">
    <p>This is an official room booking record generated by VenueNest. For queries, contact your facility administrator.</p>
    <p style="margin-top:4px">Booking #${booking.id} &nbsp;•&nbsp; Generated on ${new Date().toLocaleString()}</p>
  </div>
  <script>window.addEventListener('load', () => window.print());<\/script>
</body>
</html>`;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  useEffect(() => {
    const fetchPendingBookings = async () => {
      try {
        setIsLoading(true);
        const [data, venuesData] = await Promise.all([
          bookingService.getPendingBookings(),
          venueService.getAllVenues(),
        ]);
        setBookings(data);
        setVenues(venuesData);
      } catch (err) {
        addToast('error', 'Failed to Load', 'You may not have approval permissions.');
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchPendingBookings();
  }, [addToast]);

  const handleApprove = async (e: FormEvent<HTMLFormElement>, bookingId: number) => {
    e.preventDefault();

    const formState = approvalForms[bookingId];
    if (!formState) return;

    try {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: true },
      });

      const updatedBooking = await bookingService.approveBooking(bookingId, formState.comments);

      if (isFinalReviewer && updatedBooking.status === 1) {
        printBookingReport(updatedBooking);
      }

      const refreshedBookings = await bookingService.getPendingBookings();
      setBookings(refreshedBookings);
      addToast('success', 'Booking Approved', 'Booking has been approved and moved to the next stage.');
      setExpandedBookingId(null);
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const errData = (err as any)?.response?.data;
      const errorMsg = errData?.error || errData?.detail || 'Failed to approve booking.';
      addToast('error', 'Approval Failed', errorMsg);
    } finally {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: false },
      });
    }
  };

  const handleReject = async (e: FormEvent<HTMLFormElement>, bookingId: number) => {
    e.preventDefault();

    const formState = approvalForms[bookingId];
    if (!formState) return;

    if (!formState.comments.trim()) {
      addToast('error', 'Reason Required', 'Please provide a reason before rejecting.');
      return;
    }

    try {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: true },
      });

      await bookingService.rejectBooking(bookingId, formState.comments);

      const refreshedBookings = await bookingService.getPendingBookings();
      setBookings(refreshedBookings);
      addToast('success', 'Booking Rejected', 'Booking has been rejected and all stakeholders notified.');
      setExpandedBookingId(null);
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const errData = (err as any)?.response?.data;
      const errorMsg = errData?.error || errData?.detail || 'Failed to reject booking.';
      addToast('error', 'Rejection Failed', errorMsg);
    } finally {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: false },
      });
    }
  };

  const handleRequestEquipmentRevision = async (bookingId: number) => {
    if (!revisionReason.trim()) {
      addToast('error', 'Reason Required', 'Please provide a reason for the equipment revision request.');
      return;
    }

    try {
      setIsRequestingRevision(true);
      await bookingService.requestEquipmentRevision(bookingId, revisionReason.trim());

      // Refresh the booking in the list so equipment_revisions updates
      const updated = await bookingService.getBooking(bookingId);
      setBookings((prev) => prev.map((b) => b.id === bookingId ? updated : b));

      setRevisionBookingId(null);
      setRevisionReason('');
      addToast('success', 'Revision Requested', 'Requester has been notified to update their equipment requirements.');
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const errData = (err as any)?.response?.data;
      const errorMsg = errData?.error || errData?.detail || 'Failed to request equipment revision.';
      addToast('error', 'Request Failed', errorMsg);
    } finally {
      setIsRequestingRevision(false);
    }
  };

  const initializeForm = (bookingId: number) => {
    if (!approvalForms[bookingId]) {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: {
          bookingId,
          comments: '',
          isSubmitting: false,
        },
      });
    }
    setExpandedBookingId(expandedBookingId === bookingId ? null : bookingId);
  };

  const updateComments = (bookingId: number, comments: string) => {
    setApprovalForms({
      ...approvalForms,
      [bookingId]: {
        ...approvalForms[bookingId],
        comments,
      },
    });
  };

  const startVenueEdit = (booking: VenueBooking) => {
    setEditingVenueBookingId(booking.id);
    setSelectedVenueId(booking.venue);
    setChangeReason('');
  };

  const cancelVenueEdit = () => {
    setEditingVenueBookingId(null);
    setSelectedVenueId('');
    setChangeReason('');
  };

  const handleVenueChange = async (bookingId: number) => {
    if (selectedVenueId === '' || !changeReason.trim()) {
      addToast('error', 'Missing Fields', 'Select a venue and enter a reason.');
      return;
    }

    try {
      setIsChangingVenue(true);
      const updated = await bookingService.changeBookingVenue(bookingId, {
        venue: Number(selectedVenueId),
        reason: changeReason.trim(),
      });
      setBookings((prev) => prev.map((item) => item.id === updated.id ? updated : item));
      addToast('success', 'Venue Updated', 'Venue changed and all stakeholders were notified.');
      cancelVenueEdit();
    } catch (err: unknown) {
      const errorMsg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to change venue.';
      addToast('error', 'Venue Change Failed', errorMsg);
    } finally {
      setIsChangingVenue(false);
    }
  };

  // Returns true if the booking is currently awaiting Administration/SecurityHead approval
  const isAtSecurityHeadStage = (booking: VenueBooking) =>
    ['Administration', 'SecurityHead'].includes(booking.workflow[booking.approval_stage]);

  const handlePrint = (e: React.MouseEvent, booking: VenueBooking) => {
    e.stopPropagation();
    printBookingReport(booking);
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        {/* Header */}
        <header className="bg-white dark:bg-gray-900 shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Approval Dashboard</h1>
                <p className="text-gray-600 dark:text-gray-400">Review and approve pending bookings</p>
              </div>
              <Link
                href="/dashboard"
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-lg text-gray-600 dark:text-gray-400">Loading pending bookings...</div>
            </div>
          ) : bookings.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow">
              <p className="text-gray-600 mb-2">No pending bookings to approve.</p>
              <p className="text-sm text-gray-500">All bookings have been processed or you lack approval permissions.</p>
            </div>
          ) : (
            <>
              {/* Stats */}
              <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-gray-700">
                  <strong>{bookings.length}</strong> booking(s) pending your approval
                </p>
              </div>

              {/* Bookings List */}
              <div className="space-y-4">
                {bookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="bg-white rounded-lg shadow-md overflow-hidden border-l-4 border-yellow-500"
                  >
                    {/* Booking Summary */}
                    <div
                      onClick={() => initializeForm(booking.id)}
                      className="p-6 cursor-pointer hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex justify-between items-start mb-4">
                        <div>
                          <h3 className="text-xl font-semibold text-gray-800">{booking.purpose}</h3>
                          <p className="text-gray-600">
                            <strong>Requester:</strong> {booking.requester_username}
                          </p>
                          {booking.club_name && (
                            <p className="text-gray-600">
                              <strong>Club:</strong> {booking.club_name}
                            </p>
                          )}
                          <p className="text-gray-600">
                            <strong>Venue:</strong> {booking.venue_name}
                          </p>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <p className="text-2xl font-bold text-yellow-600">Stage {booking.approval_stage}</p>
                          <p className="text-sm text-gray-500">Needs your approval</p>
                          {booking.equipment_revisions && booking.equipment_revisions.length > 0 && (
                            <span className="inline-block px-2 py-0.5 text-xs bg-orange-100 text-orange-700 rounded-full border border-orange-300">
                              {booking.equipment_revisions.length} revision{booking.equipment_revisions.length > 1 ? 's' : ''} requested
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handlePrint(e, booking)}
                            title="Print booking details"
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-200 hover:text-gray-900 transition-colors"
                          >
                            <Printer size={13} />
                            Print
                          </button>
                        </div>
                      </div>

                      {/* Quick Details */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-4">
                        <div>
                          <span className="text-gray-500">Event Type</span>
                          <p className="font-medium text-gray-800">{booking.event_type_display}</p>
                        </div>
                        <div>
                          <span className="text-gray-500">Dates</span>
                          <p className="font-medium text-gray-800">
                            {formatDateRange(booking.date, booking.end_date)}
                          </p>
                        </div>
                        <div>
                          <span className="text-gray-500">Time</span>
                          <p className="font-medium text-gray-800">
                            {booking.start_time} - {booking.end_time}
                          </p>
                        </div>
                        <div>
                          <span className="text-gray-500">Attendees</span>
                          <p className="font-medium text-gray-800">{booking.attendees}</p>
                        </div>
                      </div>

                      {/* Expand Indicator */}
                      <div className="text-sm text-blue-600 font-medium">
                        {expandedBookingId === booking.id ? '▼ Hide Details' : '▶ Show Details & Approve'}
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {expandedBookingId === booking.id && (
                      <div className="border-t bg-gray-50 p-6 space-y-6">
                        {/* Full Details */}
                        <div className="space-y-3">
                          {booking.description && (
                            <div>
                              <p className="text-sm font-medium text-gray-700 mb-1">Description:</p>
                              <p className="text-gray-600 p-3 bg-white rounded border border-gray-200">
                                {booking.description}
                              </p>
                            </div>
                          )}

                          {booking.proposal_name && (
                            <div>
                              <p className="text-sm font-medium text-gray-700">Linked Proposal:</p>
                              <p className="text-gray-600">{booking.proposal_name}</p>
                            </div>
                          )}

                          {booking.club_name && (
                            <div>
                              <p className="text-sm font-medium text-gray-700">Club:</p>
                              <p className="text-gray-600">{booking.club_name}</p>
                            </div>
                          )}
                        </div>

                        {/* Equipment Requirements — shown to Administration/SecurityHead at their stage */}
                        {(isFinalReviewer && isAtSecurityHeadStage(booking)) && (
                          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 space-y-3">
                            <p className="text-sm font-semibold text-orange-800">Equipment Requirements</p>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                              {[
                                { label: 'Banners', value: booking.banners_required },
                                { label: 'Posters', value: booking.posters_required },
                                { label: 'Display Boards', value: booking.display_boards_required },
                                { label: 'Information Desk', value: booking.information_desk_required },
                                { label: 'Audio / Visual', value: booking.audio_visual_required },
                              ].map(({ label, value }) => (
                                <div key={label} className="bg-white border border-orange-100 rounded p-2">
                                  <p className="text-xs text-gray-500">{label}</p>
                                  <p className={`font-semibold ${value > 0 ? 'text-orange-700' : 'text-gray-400'}`}>
                                    {value}
                                  </p>
                                </div>
                              ))}
                            </div>
                            {booking.other_equipment && (
                              <div>
                                <p className="text-xs font-medium text-gray-600">Other Equipment:</p>
                                <p className="text-sm text-gray-700 mt-0.5 italic">{booking.other_equipment}</p>
                              </div>
                            )}

                            {/* Previous revision requests */}
                            {booking.equipment_revisions && booking.equipment_revisions.length > 0 && (
                              <div className="border-t border-orange-200 pt-3 space-y-2">
                                <p className="text-xs font-semibold text-orange-700">Revision History</p>
                                {booking.equipment_revisions.map((rev) => (
                                  <div key={rev.id} className="bg-white border border-orange-100 rounded p-2 text-xs">
                                    <p className="text-gray-500">
                                      {new Date(rev.created_at).toLocaleString('en-GB')} by {rev.requested_by_username}
                                    </p>
                                    <p className="text-gray-700 mt-0.5 italic">&quot;{rev.reason}&quot;</p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Request Equipment Revision form */}
                            {revisionBookingId === booking.id ? (
                              <div className="border-t border-orange-200 pt-3 space-y-2">
                                <p className="text-xs font-semibold text-orange-800">Request Revision</p>
                                <textarea
                                  value={revisionReason}
                                  onChange={(e) => setRevisionReason(e.target.value)}
                                  placeholder="Explain what needs to be changed (e.g. reduce banners to 2)..."
                                  rows={3}
                                  className="w-full px-3 py-2 border border-orange-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                                  disabled={isRequestingRevision}
                                />
                                <div className="flex gap-2 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => { setRevisionBookingId(null); setRevisionReason(''); }}
                                    className="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                                    disabled={isRequestingRevision}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestEquipmentRevision(booking.id)}
                                    className="px-3 py-1.5 text-xs bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:bg-orange-400"
                                    disabled={isRequestingRevision}
                                  >
                                    {isRequestingRevision ? 'Sending...' : 'Send Revision Request'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => { setRevisionBookingId(booking.id); setRevisionReason(''); }}
                                  className="px-3 py-1.5 text-xs bg-orange-100 text-orange-700 border border-orange-300 rounded-lg hover:bg-orange-200"
                                >
                                  Request Equipment Revision
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Approval Timeline */}
                        <ApprovalTimeline booking={booking} />

                        {/* Approval History */}
                        {booking.approvals && booking.approvals.length > 0 && (
                          <div className="bg-white p-4 rounded border border-gray-200">
                            <p className="text-sm font-medium text-gray-700 mb-3">Approval History:</p>
                            <div className="space-y-2">
                              {booking.approvals.map((approval) => (
                                <div key={approval.id} className="text-sm">
                                  <p className="text-gray-600">
                                    <strong>Stage {approval.stage}:</strong> {approval.approver_username} —{' '}
                                    <span
                                      className={
                                        approval.status === 1
                                          ? 'text-green-600 font-medium'
                                          : approval.status === 2
                                            ? 'text-red-600 font-medium'
                                            : 'text-yellow-600'
                                      }
                                    >
                                      {approval.status_display}
                                    </span>
                                  </p>
                                  {approval.comments && (
                                    <p className="text-gray-500 ml-2 italic">&quot;{approval.comments}&quot;</p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Approve / Reject */}
                        <div className="bg-white p-4 rounded border border-blue-200 space-y-4">
                          <p className="text-sm font-medium text-gray-700">Your Decision:</p>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Comments <span className="text-red-500">*</span>
                              <span className="text-xs font-normal text-gray-500 ml-1">(required for rejection)</span>
                            </label>
                            <textarea
                              value={approvalForms[booking.id]?.comments || ''}
                              onChange={(e) => updateComments(booking.id, e.target.value)}
                              placeholder="Add approval comments or rejection reason..."
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                              disabled={approvalForms[booking.id]?.isSubmitting}
                            />
                          </div>

                          <div className="flex gap-3">
                            <form
                              onSubmit={(e) => handleApprove(e, booking.id)}
                              className="flex-1"
                            >
                              <button
                                type="submit"
                                disabled={approvalForms[booking.id]?.isSubmitting}
                                className="w-full bg-green-600 text-white font-semibold py-2 rounded-lg hover:bg-green-700 transition-colors disabled:bg-green-400"
                              >
                                {approvalForms[booking.id]?.isSubmitting ? 'Approving...' : '✓ Approve'}
                              </button>
                            </form>
                            <form
                              onSubmit={(e) => handleReject(e, booking.id)}
                              className="flex-1"
                            >
                              <button
                                type="submit"
                                disabled={approvalForms[booking.id]?.isSubmitting}
                                className="w-full bg-red-600 text-white font-semibold py-2 rounded-lg hover:bg-red-700 transition-colors disabled:bg-red-400"
                              >
                                {approvalForms[booking.id]?.isSubmitting ? 'Rejecting...' : '✗ Reject'}
                              </button>
                            </form>
                          </div>
                        </div>

                        {canChangeVenue && (
                          <div className="bg-white p-4 rounded border border-indigo-200 space-y-3">
                            <p className="text-sm font-medium text-gray-700">Change Venue (Admin/Student Council)</p>

                            {editingVenueBookingId === booking.id ? (
                              <>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <select
                                    value={selectedVenueId}
                                    onChange={(event) => setSelectedVenueId(event.target.value === '' ? '' : Number(event.target.value))}
                                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                  >
                                    <option value="">Select venue</option>
                                    {venues.map((venue) => (
                                      <option key={venue.id} value={venue.id}>{venue.name}</option>
                                    ))}
                                  </select>

                                  <input
                                    type="text"
                                    value={changeReason}
                                    onChange={(event) => setChangeReason(event.target.value)}
                                    placeholder="Reason for venue change"
                                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                  />
                                </div>

                                <div className="flex gap-2 justify-end">
                                  <button
                                    type="button"
                                    onClick={cancelVenueEdit}
                                    className="px-3 py-2 text-xs bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
                                    disabled={isChangingVenue}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleVenueChange(booking.id)}
                                    className="px-3 py-2 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-indigo-400"
                                    disabled={isChangingVenue}
                                  >
                                    {isChangingVenue ? 'Updating...' : 'Update Venue'}
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => startVenueEdit(booking)}
                                  className="px-3 py-2 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                                >
                                  Change Venue
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
