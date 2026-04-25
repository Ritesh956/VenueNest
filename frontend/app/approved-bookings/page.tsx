'use client';

import { useEffect, useState, useMemo } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, VenueBooking, BookingStatus } from '@/services/bookingService';
import { PageHeader } from '@/components/ui/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { formatFullDateIST, formatDateIST } from '@/lib/dateUtils';
import {
  Calendar,
  Clock,
  Users,
  Search,
  Building2,
  CheckCircle2,
  Zap,
  Printer,
} from 'lucide-react';

function formatReadableDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getBookingDurationDates(startDate: string, endDate: string): string[] {
  const days: string[] = [];
  const current = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);

  while (current <= end) {
    days.push(
      current.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    );
    current.setDate(current.getDate() + 1);
  }

  return days;
}

function isFullyApprovedBooking(booking: VenueBooking): boolean {
  if (booking.status !== BookingStatus.APPROVED) {
    return false;
  }

  if (!booking.workflow || booking.workflow.length === 0) {
    return true;
  }

  const approvedStageSet = new Set(
    (booking.approvals || [])
      .filter((approval) => approval.status === BookingStatus.APPROVED)
      .map((approval) => approval.stage),
  );

  return booking.workflow.every((_, stageIndex) => approvedStageSet.has(stageIndex));
}

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export default function ApprovedBookingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedBookingIds, setExpandedBookingIds] = useState<Set<number>>(new Set());
  const [deletingBookingId, setDeletingBookingId] = useState<number | null>(null);
  const [isScreenShieldActive, setIsScreenShieldActive] = useState(false);
  const roleName = getRoleName(user?.role);
  const isClubMember = roleName === 'ClubMember';
  const canPrintReports = roleName === 'Administration' || roleName === 'SecurityHead' || roleName === 'StudentWelfare';
  const isAdmin = roleName === 'Admin';

  useEffect(() => {
    if (user && !roleName) {
      return;
    }

    const fetchBookings = isClubMember
      ? bookingService.getMyBookings()
      : bookingService.getAllBookings();

    fetchBookings
      .then((allBookings) => {
        const approved = allBookings.filter(isFullyApprovedBooking);
        const sorted = approved.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        setBookings(sorted);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [isClubMember, roleName, user]);

  useEffect(() => {
    let shieldTimer: ReturnType<typeof setTimeout> | undefined;

    const showShield = () => {
      setIsScreenShieldActive(true);
      if (shieldTimer) {
        clearTimeout(shieldTimer);
      }
      shieldTimer = setTimeout(() => setIsScreenShieldActive(false), 1200);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isPrintScreen = event.key === 'PrintScreen';
      const isMacScreenshotCombo = event.metaKey && event.shiftKey && (key === '3' || key === '4' || key === '5');
      const isWindowsSnipCombo = event.ctrlKey && event.shiftKey && (key === 's' || key === '4');

      if (isPrintScreen || isMacScreenshotCombo || isWindowsSnipCombo) {
        event.preventDefault();
        showShield();

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    const handleDragStart = (event: DragEvent) => {
      event.preventDefault();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setIsScreenShieldActive(true);
      } else {
        setIsScreenShieldActive(false);
      }
    };

    const handleWindowBlur = () => {
      setIsScreenShieldActive(true);
    };

    const handleWindowFocus = () => {
      setIsScreenShieldActive(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);

      if (shieldTimer) {
        clearTimeout(shieldTimer);
      }
    };
  }, []);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const match =
        b.purpose.toLowerCase().includes(search.toLowerCase()) ||
        b.venue_name.toLowerCase().includes(search.toLowerCase()) ||
        b.requester_username.toLowerCase().includes(search.toLowerCase());
      return match;
    });
  }, [bookings, search]);

  const printIndividualReport = (booking: VenueBooking) => {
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

  const printOverallReport = () => {
    const printWindow = window.open('', '_blank', 'width=1200,height=900');
    if (!printWindow) return;

    const reportRows = filteredBookings.length > 0
      ? filteredBookings
          .map((booking, index) => `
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
              <td>${booking.attendees}</td>
            </tr>
          `)
          .join('')
      : '<tr><td colspan="10" class="empty">No approved booking records available.</td></tr>';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Approved Bookings — Overall Report</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; background: #ffffff; padding: 28px 32px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
    .title { font-size: 24px; font-weight: 700; color: #1e3a5f; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 4px; }
    .meta { text-align: right; font-size: 11px; color: #64748b; line-height: 1.5; }
    .divider { border: none; border-top: 2px solid #e2e8f0; margin: 14px 0 18px; }
    .summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
    .summary-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #f8fafc; }
    .summary-card .label { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #64748b; }
    .summary-card .value { margin-top: 4px; font-size: 18px; font-weight: 700; color: #0f172a; }
    .section-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: #475569; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 8px; vertical-align: top; font-size: 11px; word-wrap: break-word; }
    th { background: #f1f5f9; color: #1e293b; text-align: left; font-weight: 700; }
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
      <h1 class="title">Approved Bookings — Overall Report</h1>
      <p class="subtitle">Detailed approved booking records for operational and security review.</p>
    </div>
    <div class="meta">
      <div><strong>Generated:</strong> ${new Date().toLocaleString('en-GB')}</div>
      <div><strong>Generated By Role:</strong> ${escapeHtml(roleName || 'N/A')}</div>
      <div><strong>Search Filter:</strong> ${escapeHtml(search.trim() || 'None')}</div>
    </div>
  </div>

  <hr class="divider" />

  <div class="summary-grid">
    <div class="summary-card"><div class="label">Total Approved</div><div class="value">${filteredBookings.length}</div></div>
    <div class="summary-card"><div class="label">Unique Venues</div><div class="value">${new Set(filteredBookings.map(b => b.venue_name)).size}</div></div>
    <div class="summary-card"><div class="label">Unique Requesters</div><div class="value">${new Set(filteredBookings.map(b => b.requester_username)).size}</div></div>
    <div class="summary-card"><div class="label">Total Attendees</div><div class="value">${filteredBookings.reduce((sum, b) => sum + (b.attendees || 0), 0)}</div></div>
  </div>

  <p class="section-title">Approved Booking Records</p>
  <table>
    <thead>
      <tr>
        <th style="width: 4%;">#</th>
        <th style="width: 6%;">ID</th>
        <th style="width: 15%;">Purpose</th>
        <th style="width: 10%;">Requester</th>
        <th style="width: 10%;">Club</th>
        <th style="width: 11%;">Venue</th>
        <th style="width: 8%;">Type</th>
        <th style="width: 12%;">Date Range</th>
        <th style="width: 10%;">Time</th>
        <th style="width: 8%;">Attendees</th>
      </tr>
    </thead>
    <tbody>
      ${reportRows}
    </tbody>
  </table>

  <div class="footer">
    <p>This document is generated by VenueNest for internal administrative use.</p>
    <p style="margin-top: 3px;">Approved Bookings Report — ${new Date().toLocaleString('en-GB')}</p>
  </div>
  <script>window.addEventListener('load', () => window.print());<\/script>
</body>
</html>`;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handleDeleteApprovedBooking = async (bookingId: number) => {
    const confirmed = window.confirm('Delete this approved booking permanently? This cannot be undone.');
    if (!confirmed) return;

    try {
      setDeletingBookingId(bookingId);
      await bookingService.deleteApprovedBooking(bookingId);
      setBookings(prev => prev.filter(item => item.id !== bookingId));
      setExpandedBookingIds(prev => {
        const next = new Set(prev);
        next.delete(bookingId);
        return next;
      });
      addToast('success', 'Booking Deleted', 'Approved booking was permanently deleted from the system.');
    } catch (error) {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      addToast('error', 'Delete Failed', message || 'Could not permanently delete approved booking.');
    } finally {
      setDeletingBookingId(null);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pb-20 relative select-none">
        {isScreenShieldActive && (
          <div className="fixed inset-0 z-[120] bg-black/95 flex items-center justify-center px-6 text-center">
            <div>
              <p className="text-white text-lg md:text-2xl font-semibold">Screenshot protection enabled</p>
              <p className="text-gray-300 text-sm md:text-base mt-2">
                Viewing is temporarily restricted while screen-capture behavior is detected.
              </p>
            </div>
          </div>
        )}

        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[110] opacity-[0.05] select-none"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-30deg, rgba(0,0,0,0.9) 0, rgba(0,0,0,0.9) 2px, transparent 2px, transparent 120px)',
          }}
        />

        <PageHeader title="Approved Bookings" />

        <section className="relative overflow-hidden py-8 md:py-12 px-4 md:px-8 lg:px-12 bg-blue-500">
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 400'%3E%3Cpath fill='%23ffffff' d='M0 400C200 400 300 0 500 0C700 0 800 400 800 400H0Z'/%3E%3C/svg%3E")`,
              backgroundSize: 'cover',
              backgroundPosition: 'bottom',
            }}
          />

          <div className="relative z-10 w-full max-w-2xl space-y-4">
            <h1 className="text-2xl md:text-3xl lg:text-4xl text-white tracking-tight">
              {isClubMember ? 'My Approved Bookings' : 'Approved Bookings'}
            </h1>
            <h1 className="text-base md:text-lg text-white">
              {isClubMember
                ? 'View only your fully approved bookings with complete stage-wise details.'
                : 'View all fully approved venue bookings sorted by latest first.'}
            </h1>
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-8">
          {/* SEARCH */}
          <div className="bg-white dark:bg-gray-900 rounded-lg md:rounded-2xl border dark:border-gray-800 shadow-sm flex flex-col sm:flex-row sm:items-center p-2 gap-2 sm:gap-3 mb-6">
            <div className="flex items-center gap-2 flex-1 px-3">
              <Search size={18} className="text-gray-400 shrink-0" />
              <input
                placeholder={isClubMember ? 'Search by purpose or venue...' : 'Search by purpose, venue, or requester...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full py-2 sm:py-3 text-xs sm:text-sm outline-none bg-transparent text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500"
              />
            </div>
            {canPrintReports && (
              <button
                type="button"
                onClick={printOverallReport}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-neutral-900 text-white rounded-lg hover:bg-neutral-800"
              >
                <Printer size={16} />
                Print Overall Report
              </button>
            )}
          </div>

          {/* STATS */}
          <div className="mb-6 p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg">
            <p className="text-sm text-gray-700 dark:text-gray-200">
              <strong>{filteredBookings.length}</strong> fully approved booking{filteredBookings.length !== 1 ? 's' : ''}
            </p>
          </div>

          {/* LOADING */}
          {isLoading && (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="bg-white dark:bg-gray-900 h-32 md:h-40 rounded-lg md:rounded-2xl animate-pulse border dark:border-gray-800" />
              ))}
            </div>
          )}

          {/* EMPTY STATE */}
          {!isLoading && filteredBookings.length === 0 && (
            <div className="bg-white dark:bg-gray-900 p-6 md:p-12 rounded-lg md:rounded-2xl border dark:border-gray-800 text-center">
              <CheckCircle2 size={32} className="mx-auto text-gray-300 mb-4" />
              <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-2 text-base md:text-lg">
                {search ? 'No bookings found' : 'No approved bookings yet'}
              </h3>
              <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400">
                {search ? 'Try adjusting your search filters.' : 'Approved bookings will appear here.'}
              </p>
            </div>
          )}

          {/* BOOKING CARDS */}
          <div className="space-y-5">
            {filteredBookings.map((booking) => {
              const isExpanded = expandedBookingIds.has(booking.id);
              const toggleExpand = () => {
                const newSet = new Set(expandedBookingIds);
                if (newSet.has(booking.id)) {
                  newSet.delete(booking.id);
                } else {
                  newSet.add(booking.id);
                }
                setExpandedBookingIds(newSet);
              };

              return (
                <div
                  key={booking.id}
                  className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden hover:shadow-md transition-shadow"
                >
                  {/* Card Header */}
                  <div
                    onClick={toggleExpand}
                    className="p-5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-emerald-500"
                  >
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">{booking.purpose}</h3>
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full flex-shrink-0">
                            Approved
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-300 mb-1">
                          <span className="font-medium">Requester:</span> {booking.requester_username}
                        </p>
                        {booking.club_name && (
                          <p className="text-sm text-gray-600 dark:text-gray-300 mb-1">
                            <span className="font-medium">Club:</span> {booking.club_name}
                          </p>
                        )}
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                          <span className="font-medium">Venue:</span> {booking.venue_name}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="text-right">
                          <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">View details</p>
                          <div className={`text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
                            ▼
                          </div>
                        </div>
                        {canPrintReports && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              printIndividualReport(booking);
                            }}
                            title="Print booking details"
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-100 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-900 transition-colors"
                          >
                            <Printer size={13} />
                            Print
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                      <div className="flex items-center gap-2">
                        <Zap size={14} className="text-blue-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Event Type</p>
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{booking.event_type_display}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar size={14} className="text-gray-600 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Start Date</p>
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                            {formatReadableDate(booking.date)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock size={14} className="text-green-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Time</p>
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                            {booking.start_time} - {booking.end_time}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users size={14} className="text-orange-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Attendees</p>
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{booking.attendees}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 p-5 space-y-4">
                      {/* Description */}
                      {booking.description && (
                        <div>
                          <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider block mb-2">
                            Description
                          </label>
                          <p className="text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                            {booking.description}
                          </p>
                        </div>
                      )}

                      {/* Booking Details */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider block mb-2">
                            Duration (Day-wise)
                          </label>
                          <div className="text-sm text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-200 dark:border-gray-800 space-y-1">
                            {getBookingDurationDates(booking.date, booking.end_date).map((day) => (
                              <p key={day} className="font-medium">{day}</p>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider block mb-2">
                            Venue
                          </label>
                          <div className="text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-100 dark:border-gray-800 flex items-center gap-2">
                            <Building2 size={14} className="text-blue-500 flex-shrink-0" />
                            {booking.venue_name}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider block mb-2">
                            Equipment Requirements
                          </label>
                          <div className="bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-200 dark:border-gray-800 space-y-2 text-sm text-gray-700 dark:text-gray-200">
                            <p><span className="font-medium">Banners:</span> {booking.banners_required}</p>
                            <p><span className="font-medium">Posters:</span> {booking.posters_required}</p>
                            <p><span className="font-medium">Display Boards:</span> {booking.display_boards_required}</p>
                            <p><span className="font-medium">Information Desk:</span> {booking.information_desk_required}</p>
                            <p><span className="font-medium">Audio / Visual:</span> {booking.audio_visual_required}</p>
                            <p><span className="font-medium">Other:</span> {booking.other_equipment || 'None'}</p>
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider block mb-2">
                            Club & Booking Info
                          </label>
                          <div className="bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-200 dark:border-gray-800 space-y-2 text-sm text-gray-700 dark:text-gray-200">
                            <p><span className="font-medium">Club:</span> {booking.club_name || 'N/A'}</p>
                            <p><span className="font-medium">Venue:</span> {booking.venue_name}</p>
                            <p><span className="font-medium">Time:</span> {booking.start_time} - {booking.end_time}</p>
                            <p><span className="font-medium">Attendees:</span> {booking.attendees}</p>
                          </div>
                        </div>
                      </div>

                      {/* Approval History */}
                      {booking.approvals && booking.approvals.length > 0 && (
                        <div className="bg-white dark:bg-gray-900 p-4 rounded border border-emerald-200 dark:border-emerald-900">
                          <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">Approval History (Stage-wise):</p>
                          <div className="space-y-2">
                            {booking.approvals.map((approval) => (
                              <div key={approval.id} className="text-sm">
                                <p className="text-gray-600 dark:text-gray-300">
                                  <strong>
                                    Stage {approval.stage + 1}
                                    {booking.workflow?.[approval.stage] ? ` (${booking.workflow[approval.stage]})` : ''}
                                    :
                                  </strong>{' '}
                                  {approval.approver_username} —{' '}
                                  <span
                                    className={
                                      approval.status === 1
                                        ? 'text-emerald-600 font-medium'
                                        : approval.status === 2
                                          ? 'text-red-600 font-medium'
                                          : 'text-yellow-600'
                                    }
                                  >
                                    {approval.status_display}
                                  </span>
                                </p>
                                {approval.approval_date && (
                                  <p className="text-gray-500 dark:text-gray-400 ml-2">
                                    Actioned on: {formatReadableDate(approval.approval_date.split('T')[0])}
                                  </p>
                                )}
                                {approval.comments && (
                                  <p className="text-gray-500 dark:text-gray-400 ml-2 italic">&quot;{approval.comments}&quot;</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {isAdmin && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleDeleteApprovedBooking(booking.id)}
                            disabled={deletingBookingId === booking.id}
                            className="px-4 py-2 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-red-400 disabled:cursor-not-allowed"
                          >
                            {deletingBookingId === booking.id ? 'Deleting...' : 'Delete Permanently'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}
