'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { PageHeader } from '@/components/ui/PageHeader';
import { bookingService, VenueBooking, BookingStatus } from '@/services/bookingService';
import { useAuth } from '@/hooks/useAuth';
import { Search, Printer, Calendar, Clock, Building2, User2 } from 'lucide-react';
import { formatFullDateIST, formatDateIST } from '@/lib/dateUtils';

const ALLOWED_ROLES = ['FacultyAdvisor', 'StudentCouncil', 'StudentWelfare', 'Administration', 'SecurityHead'];

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

function getStatusBadgeClass(status: number): string {
  switch (status) {
    case BookingStatus.APPROVED:
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200';
    case BookingStatus.PENDING:
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950/40 dark:text-yellow-200';
    case BookingStatus.REJECTED:
      return 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-200';
    case BookingStatus.CANCELLED:
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200';
    default:
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200';
  }
}

export default function ApprovedByMePage() {
  const router = useRouter();
  const { user } = useAuth();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');

  const roleName = getRoleName(user?.role);
  const username = user?.username ?? '';

  useEffect(() => {
    if (user && !ALLOWED_ROLES.includes(roleName)) {
      router.replace('/dashboard');
      return;
    }

    bookingService
      .getApprovedByMeBookings()
      .then(data => setBookings(data))
      .catch(() => setBookings([]))
      .finally(() => setIsLoading(false));
  }, [user, roleName, router]);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((b) => (
      b.purpose.toLowerCase().includes(q)
      || b.venue_name.toLowerCase().includes(q)
      || b.requester_username.toLowerCase().includes(q)
      || (b.club_name?.toLowerCase().includes(q) ?? false)
      || b.status_display.toLowerCase().includes(q)
    ));
  }, [bookings, search]);

  const getMyApprovalSummary = (booking: VenueBooking): string => {
    const mine = booking.approvals
      .filter(a => a.status === BookingStatus.APPROVED && a.approver_username === username)
      .sort((a, b) => b.stage - a.stage)[0];

    if (!mine) {
      return 'Approved by you';
    }

    const when = mine.approval_date
      ? new Date(mine.approval_date).toLocaleString('en-GB')
      : 'Date not available';

    return `Stage ${mine.stage} · ${when}`;
  };

  const getMyApprovalRecord = (booking: VenueBooking) => {
    const mine = booking.approvals
      .filter(a => a.status === BookingStatus.APPROVED && a.approver_username === username)
      .sort((a, b) => b.stage - a.stage)[0];

    return {
      stage: mine ? `Stage ${mine.stage}` : 'Approved',
      when: mine?.approval_date ? new Date(mine.approval_date).toLocaleString('en-GB') : 'N/A',
      comments: mine?.comments?.trim() ? mine.comments : '—',
    };
  };

  const handlePrintOverallReport = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) return;

    const reportRows = filteredBookings.length > 0
      ? filteredBookings
          .map((booking, index) => {
            const myApproval = getMyApprovalRecord(booking);
            return `
              <tr>
                <td>${index + 1}</td>
                <td>#${booking.id}</td>
                <td>${escapeHtml(booking.purpose)}</td>
                <td>${escapeHtml(booking.requester_username)}</td>
                <td>${escapeHtml(booking.club_name || '—')}</td>
                <td>${escapeHtml(booking.venue_name)}</td>
                <td>${escapeHtml(booking.event_type_display)}</td>
                <td>${formatDateIST(booking.date)} → ${formatDateIST(booking.end_date)}</td>
                <td>${escapeHtml(`${booking.start_time} - ${booking.end_time}`)}</td>
                <td class="status status-${booking.status}">${escapeHtml(booking.status_display)}</td>
                <td>${escapeHtml(myApproval.stage)}</td>
                <td>${escapeHtml(myApproval.when)}</td>
                <td>${escapeHtml(myApproval.comments)}</td>
              </tr>
            `;
          })
          .join('')
      : '<tr><td colspan="13" class="empty">No records available for this report.</td></tr>';

    const approvedCount = filteredBookings.filter((b) => b.status === BookingStatus.APPROVED).length;
    const pendingCount = filteredBookings.filter((b) => b.status === BookingStatus.PENDING).length;
    const rejectedCount = filteredBookings.filter((b) => b.status === BookingStatus.REJECTED).length;
    const cancelledCount = filteredBookings.filter((b) => b.status === BookingStatus.CANCELLED).length;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Approved by Me — Overall Report</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; background: #ffffff; padding: 28px 32px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
    .title { font-size: 24px; font-weight: 700; color: #1e3a5f; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 4px; }
    .meta { text-align: right; font-size: 11px; color: #64748b; line-height: 1.5; }
    .divider { border: none; border-top: 2px solid #e2e8f0; margin: 14px 0 18px; }
    .summary-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
    .summary-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #f8fafc; }
    .summary-card .label { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #64748b; }
    .summary-card .value { margin-top: 4px; font-size: 18px; font-weight: 700; color: #0f172a; }
    .section-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: #475569; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 8px; vertical-align: top; font-size: 11px; word-wrap: break-word; }
    th { background: #f1f5f9; color: #1e293b; text-align: left; font-weight: 700; }
    .status { font-weight: 700; }
    .status-0 { color: #92400e; }
    .status-1 { color: #065f46; }
    .status-2 { color: #991b1b; }
    .status-3 { color: #374151; }
    .empty { text-align: center; color: #94a3b8; padding: 18px; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 10px; }
    @media print {
      body { padding: 8mm; }
      @page { size: A4 landscape; margin: 8mm; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Approved by Me — Overall Report</h1>
      <p class="subtitle">Detailed listing of bookings approved by the current approver, including partially approved workflows.</p>
    </div>
    <div class="meta">
      <div><strong>Generated:</strong> ${new Date().toLocaleString('en-GB')}</div>
      <div><strong>Generated By:</strong> ${escapeHtml(username || 'N/A')}</div>
      <div><strong>Role:</strong> ${escapeHtml(roleName || 'N/A')}</div>
      <div><strong>Search Filter:</strong> ${escapeHtml(search.trim() || 'None')}</div>
    </div>
  </div>

  <hr class="divider" />

  <div class="summary-grid">
    <div class="summary-card"><div class="label">Total Records</div><div class="value">${filteredBookings.length}</div></div>
    <div class="summary-card"><div class="label">Approved</div><div class="value">${approvedCount}</div></div>
    <div class="summary-card"><div class="label">Pending</div><div class="value">${pendingCount}</div></div>
    <div class="summary-card"><div class="label">Rejected</div><div class="value">${rejectedCount}</div></div>
    <div class="summary-card"><div class="label">Cancelled</div><div class="value">${cancelledCount}</div></div>
  </div>

  <p class="section-title">Detailed Booking Records</p>
  <table>
    <thead>
      <tr>
        <th style="width: 3%;">#</th>
        <th style="width: 5%;">ID</th>
        <th style="width: 11%;">Purpose</th>
        <th style="width: 8%;">Requester</th>
        <th style="width: 8%;">Club</th>
        <th style="width: 9%;">Venue</th>
        <th style="width: 7%;">Type</th>
        <th style="width: 10%;">Date Range</th>
        <th style="width: 8%;">Time</th>
        <th style="width: 7%;">Status</th>
        <th style="width: 7%;">My Stage</th>
        <th style="width: 9%;">My Approval Date</th>
        <th style="width: 8%;">My Comments</th>
      </tr>
    </thead>
    <tbody>
      ${reportRows}
    </tbody>
  </table>

  <div class="footer">
    <p>This document is generated by VenueNest and intended for internal administrative reporting.</p>
    <p style="margin-top: 3px;">Approved by Me — ${escapeHtml(username || 'N/A')} — ${new Date().toLocaleString('en-GB')}</p>
  </div>

  <script>window.addEventListener('load', () => window.print());<\/script>
</body>
</html>`;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handlePrintBooking = (booking: VenueBooking) => {
    const printWindow = window.open('', '_blank', 'width=960,height=800');
    if (!printWindow) return;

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

    let myApprovedMaxStage = -1;
    booking.approvals?.forEach((approval) => {
      if (
        approval.status === BookingStatus.APPROVED
        && approval.approver_username === username
        && approval.stage > myApprovedMaxStage
      ) {
        myApprovedMaxStage = approval.stage;
      }
    });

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

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pb-20">
        <PageHeader title="Approved by Me" />

        <section className="relative overflow-hidden py-8 md:py-12 px-4 md:px-8 lg:px-12 bg-blue-500 print:hidden">
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 400'%3E%3Cpath fill='%23ffffff' d='M0 400C200 400 300 0 500 0C700 0 800 400 800 400H0Z'/%3E%3C/svg%3E")`,
              backgroundSize: 'cover',
              backgroundPosition: 'bottom',
            }}
          />
          <div className="relative z-10 w-full max-w-3xl space-y-2">
            <h1 className="text-2xl md:text-3xl lg:text-4xl text-white tracking-tight">Approved by Me</h1>
            <p className="text-base md:text-lg text-white">
              Bookings you have approved, including partially approved workflows.
            </p>
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-8">
          <div className="hidden print:block mb-5">
            <h2 className="text-xl font-bold text-black">Approved by Me Report</h2>
            <p className="text-sm text-black">Generated on {new Date().toLocaleString('en-GB')}</p>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-lg md:rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm flex flex-col sm:flex-row sm:items-center p-2 gap-2 sm:gap-3 mb-4 print:hidden">
            <div className="flex items-center gap-2 flex-1 px-3">
              <Search size={18} className="text-gray-400 dark:text-gray-500 shrink-0" />
              <input
                placeholder="Search by purpose, venue, requester, club, or status..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full py-2 sm:py-3 text-xs sm:text-sm outline-none bg-transparent text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500"
              />
            </div>
            <button
              onClick={handlePrintOverallReport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-neutral-900 text-white rounded-lg hover:bg-neutral-800"
            >
              <Printer size={16} />
              Print Report
            </button>
          </div>

          <div className="mb-6 p-4 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg">
            <p className="text-sm text-gray-700 dark:text-gray-200">
              <strong>{filteredBookings.length}</strong> booking{filteredBookings.length !== 1 ? 's' : ''} approved by you
            </p>
          </div>

          {isLoading && (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="bg-white dark:bg-gray-900 h-28 rounded-lg md:rounded-xl animate-pulse border border-gray-100 dark:border-gray-800" />
              ))}
            </div>
          )}

          {!isLoading && filteredBookings.length === 0 && (
            <div className="bg-white dark:bg-gray-900 p-8 rounded-lg md:rounded-xl border border-gray-100 dark:border-gray-800 text-center">
              <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-2 text-base md:text-lg">No records found</h3>
              <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400">Bookings you approve will appear here.</p>
            </div>
          )}

          {!isLoading && filteredBookings.length > 0 && (
            <div className="space-y-4">
              {filteredBookings.map((booking) => (
                <div key={booking.id} className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-xl p-5 shadow-sm print:shadow-none print:border-gray-300">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">{booking.purpose}</h3>
                      <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{booking.description || 'No description provided.'}</p>
                    </div>
                    <span className={`self-start px-2.5 py-1 text-xs font-bold rounded-full ${getStatusBadgeClass(booking.status)}`}>
                      {booking.status_display}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-sm text-gray-700 dark:text-gray-200">
                    <div className="flex items-center gap-2"><Building2 size={14} className="text-gray-600 dark:text-gray-300" />{booking.venue_name}</div>
                    <div className="flex items-center gap-2 px-2.5 py-1.5 bg-white dark:bg-gray-950 rounded-lg border border-gray-200 dark:border-gray-800"><Calendar size={14} className="text-gray-600 dark:text-gray-300 flex-shrink-0" /><span className="text-gray-700 dark:text-gray-200 font-medium">{formatDateIST(booking.date)}</span></div>
                    <div className="flex items-center gap-2"><Clock size={14} className="text-gray-600 dark:text-gray-300" />{booking.start_time} - {booking.end_time}</div>
                    <div className="flex items-center gap-2"><User2 size={14} className="text-gray-600 dark:text-gray-300" />{booking.requester_username}</div>
                  </div>

                  <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-200 uppercase tracking-wide">My Approval</p>
                    <p className="text-sm text-emerald-800 dark:text-emerald-200 mt-1">{getMyApprovalSummary(booking)}</p>
                  </div>

                  <div className="mt-3 flex justify-end print:hidden">
                    <button
                      type="button"
                      onClick={() => handlePrintBooking(booking)}
                      title="Print booking details"
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white transition-colors"
                    >
                      <Printer size={13} />
                      Print Individual Report
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
