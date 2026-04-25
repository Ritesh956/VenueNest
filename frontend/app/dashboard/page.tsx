'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, VenueBooking, BookingStatus } from '@/services/bookingService';
import { venueService, BlockedPeriod, VenueBlockedPeriod, Venue } from '@/services/venueService';
import { clubService, Club } from '@/services/clubService';
import { proposalService, Proposal, ProposalWindowResponse } from '@/services/proposalService';
import { importantMessageService, ImportantDashboardMessage } from '@/services/importantMessageService';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatDateIST, formatTimeIST } from '@/lib/dateUtils';
import { DateCard, TimeHighlight } from '@/components/DateCard';
import {
  Calendar, ChevronLeft, ChevronRight, BarChart2, Users, Building2,
  CheckSquare, ShieldAlert, Plus, Trash2, BookOpen, Shield, ArrowRight, ClipboardList, Clock,
  CheckCircle2, Circle, RefreshCw, CalendarCheck, Zap, AlertOctagon, FileText, XCircle
} from 'lucide-react';
import Image from 'next/image';
import banner from "@/public/backgrounds/dashboard.png";

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const STATUS_LABELS: Record<number, string> = { 0: 'Pending', 1: 'Approved', 2: 'Rejected' };

function getStatusColor(status: number): string {
  switch (status) {
    case 0: return 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-950/30 dark:text-yellow-200 dark:border-yellow-700';
    case 1: return 'bg-green-100 text-green-800 border-green-300 dark:bg-green-950/30 dark:text-green-200 dark:border-green-700';
    case 2: return 'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/30 dark:text-red-200 dark:border-red-700';
    default: return 'bg-gray-100 text-gray-800 border-gray-300 dark:bg-gray-800 dark:text-gray-100 dark:border-gray-600';
  }
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [club, setClub] = useState<Club | null>(null);
  const [viewType, setViewType] = useState<'month' | 'week' | 'day'>('month');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [blockedPeriods, setBlockedPeriods] = useState<BlockedPeriod[]>([]);
  const [newPeriod, setNewPeriod] = useState({ name: '', start_date: '', end_date: '' });
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueBlockedPeriods, setVenueBlockedPeriods] = useState<VenueBlockedPeriod[]>([]);
  const [newVenuePeriod, setNewVenuePeriod] = useState({ venue: '', name: '', start_date: '', end_date: '' });
  const [periodLoading, setPeriodLoading] = useState(false);
  const [venuePeriodLoading, setVenuePeriodLoading] = useState(false);
  const [scheduleMode, setScheduleMode] = useState<'day' | 'week'>('day');
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [pendingBookings, setPendingBookings] = useState<VenueBooking[]>([]);
  const [expandedBookingIds, setExpandedBookingIds] = useState<Set<number>>(new Set());
  const [isLoadingApprovals, setIsLoadingApprovals] = useState(false);
  const [approvalForms, setApprovalForms] = useState<{ [key: number]: { comments: string; isSubmitting: boolean } }>({});
  const [pendingProposals, setPendingProposals] = useState<Proposal[]>([]);
  const [importantMessages, setImportantMessages] = useState<ImportantDashboardMessage[]>([]);
  const [importantMessagesLoading, setImportantMessagesLoading] = useState(false);
  const [isLoadingProposals, setIsLoadingProposals] = useState(false);
  const [expandedProposalIds, setExpandedProposalIds] = useState<Set<number>>(new Set());
  const [proposalForms, setProposalForms] = useState<{ [key: number]: { reason: string; isSubmitting: boolean } }>({});
  const [acceptedWindowByProposalId, setAcceptedWindowByProposalId] = useState<Record<number, ProposalWindowResponse | null>>({});
  const [acceptedWindowLoadingByProposalId, setAcceptedWindowLoadingByProposalId] = useState<Record<number, boolean>>({});
  const [acceptedWindowErrorByProposalId, setAcceptedWindowErrorByProposalId] = useState<Record<number, boolean>>({});
  const { addToast } = useToast();

  const roleName = getRoleName(user?.role);
  const isAdmin = roleName === 'Admin';
  const isStudentCouncil = roleName === 'StudentCouncil';
  const isFacultyAdvisor = roleName === 'FacultyAdvisor';
  const isStudentWelfare = roleName === 'StudentWelfare';
  const isSecurityHead = roleName === 'SecurityHead';
  const isAdministration = roleName === 'Administration';
  const isSecurityOrAdministration = isAdministration || isSecurityHead;
  const isClubMember = roleName === 'ClubMember';
  const canManageBlockedPeriods = isAdmin || isStudentCouncil || isStudentWelfare;
  const canSeeAllBookings = ['Admin', 'StudentWelfare', 'StudentCouncil'].includes(roleName);
  const canSeeAnalytics = ['Admin', 'StudentWelfare'].includes(roleName);
  const canSeeDailySchedule = ['Admin', 'StudentWelfare', 'Administration', 'SecurityHead'].includes(roleName);
  const canApproveBookings = ['FacultyAdvisor', 'StudentWelfare', 'Administration', 'SecurityHead', 'Admin'].includes(roleName);
  const canSeeAllProposals = ['Admin', 'StudentWelfare'].includes(roleName);
  const canSeeApprovedByMe = ['FacultyAdvisor', 'StudentCouncil', 'StudentWelfare', 'Administration', 'SecurityHead'].includes(roleName);

  // Get latest booking created by current user
  const userLatestBooking = bookings
    .filter(b => b.requester_username === user?.username)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

  useEffect(() => {
    bookingService.getAllBookings().then(setBookings).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isFacultyAdvisor && !isStudentWelfare && !isSecurityOrAdministration) return;
    setIsLoadingApprovals(true);
    bookingService.getPendingBookings()
      .then(setPendingBookings)
      .catch(() => {})
      .finally(() => setIsLoadingApprovals(false));
  }, [isFacultyAdvisor, isStudentWelfare, isSecurityOrAdministration]);

  useEffect(() => {
    if (!isStudentWelfare) return;
    setIsLoadingProposals(true);
    proposalService.getPendingProposals()
      .then(setPendingProposals)
      .catch(() => {})
      .finally(() => setIsLoadingProposals(false));
  }, [isStudentWelfare]);

  useEffect(() => {
    if (!canManageBlockedPeriods) return;
    Promise.all([
      venueService.getBlockedPeriods(),
      venueService.getVenueBlockedPeriods(),
      venueService.getAllVenues(),
    ])
      .then(([globalPeriods, scopedPeriods, allVenues]) => {
        setBlockedPeriods(globalPeriods);
        setVenueBlockedPeriods(scopedPeriods);
        setVenues(allVenues);
      })
      .catch(() => {});
  }, [canManageBlockedPeriods]);

  useEffect(() => {
    if (!isClubMember) return;
    clubService.getMyClub().then(setClub).catch(() => {});
  }, [isClubMember]);

  useEffect(() => {
    if (!isClubMember) return;
    setImportantMessagesLoading(true);
    importantMessageService.getClubMemberMessages()
      .then(setImportantMessages)
      .catch(() => setImportantMessages([]))
      .finally(() => setImportantMessagesLoading(false));
  }, [isClubMember]);

  const handleCreateBlockedPeriod = async () => {
    if (!newPeriod.name || !newPeriod.start_date || !newPeriod.end_date) return;
    setPeriodLoading(true);
    try {
      const created = await venueService.createBlockedPeriod(newPeriod);
      setBlockedPeriods(prev => [...prev, created]);
      setNewPeriod({ name: '', start_date: '', end_date: '' });
    } catch {
      // error handled silently
    } finally {
      setPeriodLoading(false);
    }
  };

  const handleDeleteBlockedPeriod = async (id: number) => {
    try {
      await venueService.deleteBlockedPeriod(id);
      setBlockedPeriods(prev => prev.filter(p => p.id !== id));
    } catch {
      // error handled silently
    }
  };

  const handleCreateVenueBlockedPeriod = async () => {
    if (!newVenuePeriod.venue || !newVenuePeriod.name || !newVenuePeriod.start_date || !newVenuePeriod.end_date) return;
    setVenuePeriodLoading(true);
    try {
      const created = await venueService.createVenueBlockedPeriod({
        venue: Number(newVenuePeriod.venue),
        name: newVenuePeriod.name,
        start_date: newVenuePeriod.start_date,
        end_date: newVenuePeriod.end_date,
      });
      setVenueBlockedPeriods(prev => [...prev, created]);
      setNewVenuePeriod({ venue: '', name: '', start_date: '', end_date: '' });
    } catch {
      // error handled silently
    } finally {
      setVenuePeriodLoading(false);
    }
  };

  const handleDeleteVenueBlockedPeriod = async (id: number) => {
    try {
      await venueService.deleteVenueBlockedPeriod(id);
      setVenueBlockedPeriods(prev => prev.filter(p => p.id !== id));
    } catch {
      // error handled silently
    }
  };

  const initializeApprovalForm = (bookingId: number) => {
    if (!approvalForms[bookingId]) {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: {
          comments: '',
          isSubmitting: false,
        },
      });
    }
  };

  const updateApprovalComments = (bookingId: number, comments: string) => {
    setApprovalForms({
      ...approvalForms,
      [bookingId]: {
        ...approvalForms[bookingId],
        comments,
      },
    });
  };

  const handleApproveBooking = async (bookingId: number) => {
    const formState = approvalForms[bookingId];
    if (!formState) return;

    try {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: true },
      });

      await bookingService.approveBooking(bookingId, formState.comments);

      setPendingBookings(prev => prev.filter(b => b.id !== bookingId));
      addToast('success', 'Booking Approved', 'Booking has been approved and moved to the next stage.');
      
      // Close the expanded card
      const newSet = new Set(expandedBookingIds);
      newSet.delete(bookingId);
      setExpandedBookingIds(newSet);
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { error?: string; detail?: string } } })?.response?.data;
      const errorMsg = errData?.error || errData?.detail || 'Failed to approve booking.';
      addToast('error', 'Approval Failed', errorMsg);
    } finally {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: false },
      });
    }
  };

  const handleRejectBooking = async (bookingId: number) => {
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

      setPendingBookings(prev => prev.filter(b => b.id !== bookingId));
      addToast('success', 'Booking Rejected', 'Booking has been rejected and all stakeholders notified.');
      
      // Close the expanded card
      const newSet = new Set(expandedBookingIds);
      newSet.delete(bookingId);
      setExpandedBookingIds(newSet);
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { error?: string; detail?: string } } })?.response?.data;
      const errorMsg = errData?.error || errData?.detail || 'Failed to reject booking.';
      addToast('error', 'Rejection Failed', errorMsg);
    } finally {
      setApprovalForms({
        ...approvalForms,
        [bookingId]: { ...formState, isSubmitting: false },
      });
    }
  };

  const handleApproveProposal = async (proposalId: number) => {
    setProposalForms(prev => ({ ...prev, [proposalId]: { ...prev[proposalId], reason: prev[proposalId]?.reason ?? '', isSubmitting: true } }));
    try {
      await proposalService.approveProposal(proposalId);
      setPendingProposals(prev => prev.filter(p => p.id !== proposalId));
      setExpandedProposalIds(prev => { const s = new Set(prev); s.delete(proposalId); return s; });
      addToast('success', 'Proposal Approved', 'The proposal has been approved.');
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { error?: string; detail?: string } } })?.response?.data;
      addToast('error', 'Approval Failed', errData?.error || errData?.detail || 'Failed to approve proposal.');
    } finally {
      setProposalForms(prev => ({ ...prev, [proposalId]: { ...prev[proposalId], isSubmitting: false } }));
    }
  };

  const handleRejectProposal = async (proposalId: number) => {
    const reason = proposalForms[proposalId]?.reason ?? '';
    if (!reason.trim()) {
      addToast('error', 'Reason Required', 'Please provide a rejection reason.');
      return;
    }
    setProposalForms(prev => ({ ...prev, [proposalId]: { ...prev[proposalId], isSubmitting: true } }));
    try {
      await proposalService.rejectProposal(proposalId, reason);
      setPendingProposals(prev => prev.filter(p => p.id !== proposalId));
      setExpandedProposalIds(prev => { const s = new Set(prev); s.delete(proposalId); return s; });
      addToast('success', 'Proposal Rejected', 'The proposal has been rejected.');
    } catch (err: unknown) {
      const errData = (err as { response?: { data?: { error?: string; detail?: string } } })?.response?.data;
      addToast('error', 'Rejection Failed', errData?.error || errData?.detail || 'Failed to reject proposal.');
    } finally {
      setProposalForms(prev => ({ ...prev, [proposalId]: { ...prev[proposalId], isSubmitting: false } }));
    }
  };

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

  // Calendar helpers
  const formatDateString = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const getBookingsForDate = (date: Date) => bookings.filter((b) => b.date === formatDateString(date));

  const goToPrevious = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1));
  const goToNext = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1));
  const goToToday = () => setCurrentDate(new Date());

  const isDateBlocked = (date: Date) => {
    const d = formatDateString(date);
    return blockedPeriods.some(p => d >= p.start_date && d <= p.end_date);
  };

  const renderMonthView = () => {
    const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
    const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
    const days = Array.from({ length: firstDay }, (_, i) => <div key={`empty-${i}`} className='bg-neutral-50/50 dark:bg-neutral-900/30' />);

    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
      const dayBookings = getBookingsForDate(date);
      const isToday = date.toDateString() === new Date().toDateString();
      const blocked = isDateBlocked(date);

      days.push(
        <div key={day} className={`min-h-[120px] p-2 border-r border-b border-neutral-100 dark:border-neutral-800 transition-all ${isToday ? 'bg-blue-50/30 dark:bg-blue-950/30' : blocked ? 'bg-red-50/30 dark:bg-red-950/30' : 'bg-white dark:bg-gray-900'}`}>
          <div className={`text-xs font-bold mb-2 ${isToday ? 'text-blue-600 dark:text-blue-400' : blocked ? 'text-red-400 dark:text-red-300' : 'text-neutral-400 dark:text-neutral-500'}`}>{day}</div>
          {blocked && <div className="text-[8px] text-red-500 dark:text-red-300 font-semibold mb-0.5">Blocked</div>}
          <div className='space-y-1'>
            {dayBookings.slice(0, 2).map((b) => (
              <div key={b.id} className='text-[10px] bg-blue-500/10 dark:bg-blue-500/20 text-blue-700 dark:text-blue-200 p-1 rounded truncate font-medium'>{b.venue_name}</div>
            ))}
            {dayBookings.length > 2 && (
              <div className='text-[8px] text-blue-600 dark:text-blue-300 font-semibold'>+{dayBookings.length - 2}</div>
            )}
          </div>
        </div>
      );
    }
    return days;
  };

  const renderWeekView = () => {
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
    return (
      <div className="grid grid-cols-7 border-l border-t border-neutral-100 dark:border-neutral-800">
        {Array.from({ length: 7 }).map((_, i) => {
          const date = new Date(startOfWeek);
          date.setDate(startOfWeek.getDate() + i);
          const blocked = isDateBlocked(date);
          return (
            <div key={i} className={`min-h-[500px] border-r border-b border-neutral-100 dark:border-neutral-800 p-3 ${blocked ? 'bg-red-50/30 dark:bg-red-950/30' : 'bg-white dark:bg-gray-900'}`}>
              <div className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase mb-4">{date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</div>
              {blocked && <div className="text-[8px] text-red-500 dark:text-red-300 font-semibold mb-2">Blocked</div>}
              {getBookingsForDate(date).map(b => (
                <div key={b.id} className="text-[10px] p-2 mb-2 bg-blue-50 dark:bg-blue-950/30 border-l-2 border-blue-500 text-blue-800 dark:text-blue-200 rounded">{b.start_time} - {b.venue_name}</div>
              ))}
            </div>
          );
        })}
      </div>
    );
  };

  const renderDayView = () => (
    <div className="border border-neutral-100 dark:border-neutral-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
      {Array.from({ length: 24 }).map((_, hour) => (
        <div key={hour} className="flex border-b border-neutral-100 dark:border-neutral-800">
          <div className="w-16 p-4 text-[10px] font-bold text-neutral-400 dark:text-neutral-500 bg-neutral-50 dark:bg-gray-800 border-r border-neutral-100 dark:border-neutral-800">{hour}:00</div>
          <div className="flex-1 p-2 grid grid-cols-2 gap-2">
            {bookings.filter(b => parseInt(b.start_time) === hour).map(b => (
              <div key={b.id} className="text-xs p-3 bg-blue-500 text-white rounded-lg font-medium shadow-sm">{b.purpose} @ {b.venue_name}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  // Schedule helpers
  const todayStr = (() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  })();
  const approvedBookings = bookings.filter(b => b.status === BookingStatus.APPROVED);

  const dayScheduleBookings = approvedBookings
    .filter(b => b.date === scheduleDate)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const weekScheduleBookings = weekDates.map(date => ({
    date,
    bookings: approvedBookings
      .filter(b => b.date === date)
      .sort((a, b) => a.start_time.localeCompare(b.start_time)),
  }));

  const BookingScheduleCard = ({ booking }: { booking: VenueBooking }) => (
    <div className="flex items-start gap-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700">
      <div className="flex-shrink-0 flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 font-medium min-w-[90px]">
        <Clock size={12} className="text-gray-400" />
        {booking.start_time} – {booking.end_time}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">{booking.venue_name}</span>
          <span className="text-xs px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full font-medium">Approved</span>
          <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full">{booking.event_type_display}</span>
        </div>
        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5 truncate">{booking.purpose}</p>
        {booking.club_name && <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5">{booking.club_name}</p>}
      </div>
      {booking.attendees > 0 && (
        <span className="text-xs text-gray-400 dark:text-gray-400 flex-shrink-0">{booking.attendees} pax</span>
      )}
    </div>
  );

  const getApprovalStageColor = (status: BookingStatus): { bg: string; text: string } => {
    switch (status) {
      case BookingStatus.PENDING:
        return { bg: 'bg-yellow-50 dark:bg-yellow-950/30', text: 'text-yellow-700 dark:text-yellow-200' };
      case BookingStatus.APPROVED:
        return { bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-700 dark:text-emerald-200' };
      case BookingStatus.REJECTED:
        return { bg: 'bg-red-50 dark:bg-red-950/30', text: 'text-red-700 dark:text-red-200' };
      case BookingStatus.CANCELLED:
        return { bg: 'bg-gray-100 dark:bg-gray-800', text: 'text-gray-700 dark:text-gray-200' };
      default:
        return { bg: 'bg-gray-50 dark:bg-gray-800', text: 'text-gray-700 dark:text-gray-200' };
    }
  };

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
      <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
        <p className="text-xs text-gray-500 font-medium mb-4">Approval Timeline</p>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {stageStatuses.map((stage, index) => (
            <div key={index} className="flex flex-col items-center">
              {/* Stage Circle */}
              <div className="flex items-center justify-center mb-2">
                {stage.status === 'approved' ? (
                  <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 size={16} className="text-emerald-600" strokeWidth={3} />
                  </div>
                ) : stage.status === 'rejected' ? (
                  <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                    <XCircle size={16} className="text-red-600" strokeWidth={3} />
                  </div>
                ) : stage.status === 'pending' ? (
                  <div className="w-8 h-8 rounded-full bg-yellow-100 flex items-center justify-center flex-shrink-0">
                    <RefreshCw size={16} className="text-yellow-600 animate-spin" strokeWidth={3} />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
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

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pb-12">
        <PageHeader title="Dashboard" />

        {/* Hero Banner */}
        <section className='relative overflow-hidden px-4 md:px-8 py-8 md:py-12 bg-blue-500 flex flex-col md:flex-row items-center'>
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 400'%3E%3Cpath fill='%23ffffff' d='M0 400C200 400 300 0 500 0C700 0 800 400 800 400H0Z'/%3E%3C/svg%3E")`,
              backgroundSize: 'cover',
              backgroundPosition: 'bottom'
            }}
          />
          <div className='relative z-10 w-full md:w-2/3 text-center md:text-left mb-4 md:mb-0'>
            <h1 className='text-lg md:text-2xl text-white'>Welcome back,</h1>
            <h1 className='text-2xl md:text-4xl text-white font-bold mt-2 md:mt-3'>
              {user?.first_name} {user?.last_name}
            </h1>
          </div>
          <div className='relative z-10 py-2 w-full md:w-1/3 flex items-center justify-center md:justify-end md:pr-8'>
            <Image
              src={banner}
              alt="Dashboard Banner"
              height={250}
              width={250}
              className="object-cover rotate-180 h-auto w-40 md:w-80"
            />
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-8">

          {/* ── Admin Overview + Manage ── */}
          {isAdmin && (
            <section>
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-4">Overview</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* All Bookings */}
                <a
                  href="/all-bookings"
                  className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-blue-50 text-blue-500 transition-transform duration-200 group-hover:scale-110">
                    <BookOpen size={22} strokeWidth={2} />
                  </div>
                  <div className="grow">
                    <h4 className="text-base font-bold text-gray-900 dark:text-white">All Bookings</h4>
                    <p className="text-sm text-gray-400 mt-1">View and manage every booking in the system</p>
                  </div>
                  <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                    <ArrowRight size={15} />
                  </div>
                </a>

                {/* All Approvals */}
                <a
                  href="/approvals"
                  className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-emerald-50 text-emerald-500 transition-transform duration-200 group-hover:scale-110">
                    <CheckSquare size={22} strokeWidth={2} />
                  </div>
                  <div className="grow">
                    <h4 className="text-base font-bold text-gray-900 dark:text-white">All Approvals</h4>
                    <p className="text-sm text-gray-400 mt-1">Pending and historical approval requests</p>
                  </div>
                  <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                    <ArrowRight size={15} />
                  </div>
                </a>

                {/* Analytics */}
                {/* All Proposals */}
                <a
                  href="/all-proposals"
                  className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-purple-50 text-purple-500 transition-transform duration-200 group-hover:scale-110">
                    <FileText size={22} strokeWidth={2} />
                  </div>
                  <div className="grow">
                    <h4 className="text-base font-bold text-gray-900 dark:text-white">All Proposals</h4>
                    <p className="text-sm text-gray-400 mt-1">Review and act on submitted proposals</p>
                  </div>
                  <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                    <ArrowRight size={15} />
                  </div>
                </a>

                {/* Analytics */}
                <a
                  href="/analytics"
                  className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-violet-50 text-violet-500 transition-transform duration-200 group-hover:scale-110">
                    <BarChart2 size={22} strokeWidth={2} />
                  </div>
                  <div className="grow">
                    <h4 className="text-base font-bold text-gray-900 dark:text-white">Analytics</h4>
                    <p className="text-sm text-gray-400 mt-1">Usage stats, trends and booking insights</p>
                  </div>
                  <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                    <ArrowRight size={15} />
                  </div>
                </a>

                {/* Manage — composite card */}
                <div className="flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-orange-50 text-orange-500">
                    <Shield size={22} strokeWidth={2} />
                  </div>
                  <div className="grow">
                    <h4 className="text-base font-bold text-gray-900 dark:text-white">Manage</h4>
                    <p className="text-sm text-gray-400 mt-1 mb-4">Admin controls for key resources</p>
                    <div className="space-y-2">
                      {[
                        { label: 'Club Management', href: '/admin/clubs', icon: Shield, color: 'bg-rose-50 text-rose-600' },
                        { label: 'User Management', href: '/admin/users', icon: Users, color: 'bg-orange-50 text-orange-600' },
                        { label: 'Venue Management', href: '/admin/venues', icon: Building2, color: 'bg-sky-50 text-sky-600' },
                        { label: 'Important Messages', href: '/admin/important-messages', icon: AlertOctagon, color: 'bg-red-50 text-red-600' },
                      ].map(sub => (
                        <a
                          key={sub.label}
                          href={sub.href}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors group/sub"
                        >
                          <span className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${sub.color}`}>
                            <sub.icon size={13} strokeWidth={2.5} />
                          </span>
                          <span className="text-sm font-medium text-gray-700 dark:text-gray-200 group-hover/sub:text-gray-900 dark:group-hover/sub:text-white">{sub.label}</span>
                          <ArrowRight size={12} className="ml-auto text-gray-300 group-hover/sub:text-gray-500 transition-colors" />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Non-admin roles that can see all bookings / analytics / approvals */}
          {!isAdmin && (canSeeAllBookings || canSeeAnalytics || isSecurityOrAdministration) && (
            <section>
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-4">Overview</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {canSeeAllBookings && (
                  <a
                    href="/all-bookings"
                    className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-blue-50 text-blue-500 transition-transform duration-200 group-hover:scale-110">
                      <BookOpen size={22} strokeWidth={2} />
                    </div>
                    <div className="grow">
                      <h4 className="text-base font-bold text-gray-900 dark:text-white">All Bookings</h4>
                      <p className="text-sm text-gray-400 mt-1">View every booking in the system</p>
                    </div>
                    <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                      <ArrowRight size={15} />
                    </div>
                  </a>
                )}
                {(canSeeAllBookings && !isSecurityOrAdministration) && (
                  <a
                    href="/approvals"
                    className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-emerald-50 text-emerald-500 transition-transform duration-200 group-hover:scale-110">
                      <CheckSquare size={22} strokeWidth={2} />
                    </div>
                    <div className="grow">
                      <h4 className="text-base font-bold text-gray-900 dark:text-white">Approvals</h4>
                      <p className="text-sm text-gray-400 mt-1">Pending and historical approval requests</p>
                    </div>
                    <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                      <ArrowRight size={15} />
                    </div>
                  </a>
                )}
                {canSeeAnalytics && (
                  <a
                    href="/analytics"
                    className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-violet-50 text-violet-500 transition-transform duration-200 group-hover:scale-110">
                      <BarChart2 size={22} strokeWidth={2} />
                    </div>
                    <div className="grow">
                      <h4 className="text-base font-bold text-gray-900 dark:text-white">Analytics</h4>
                      <p className="text-sm text-gray-400 mt-1">Usage stats, trends and booking insights</p>
                    </div>
                    <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                      <ArrowRight size={15} />
                    </div>
                  </a>
                )}
                {canSeeAllProposals && (
                  <a
                    href="/all-proposals"
                    className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-purple-50 text-purple-500 transition-transform duration-200 group-hover:scale-110">
                      <FileText size={22} strokeWidth={2} />
                    </div>
                    <div className="grow">
                      <h4 className="text-base font-bold text-gray-900 dark:text-white">All Proposals</h4>
                      <p className="text-sm text-gray-400 mt-1">Review and act on submitted proposals</p>
                    </div>
                    <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                      <ArrowRight size={15} />
                    </div>
                  </a>
                )}
                {canSeeApprovedByMe && !isSecurityOrAdministration && (
                  <a
                    href="/approved-by-me"
                    className="group flex flex-col h-full p-6 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4 bg-emerald-50 text-emerald-500 transition-transform duration-200 group-hover:scale-110">
                      <CheckSquare size={22} strokeWidth={2} />
                    </div>
                    <div className="grow">
                      <h4 className="text-base font-bold text-gray-900 dark:text-white">Approved by Me</h4>
                      <p className="text-sm text-gray-400 mt-1">Bookings you approved, including partial approvals</p>
                    </div>
                    <div className="mt-4 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                      <ArrowRight size={15} />
                    </div>
                  </a>
                )}
              </div>
            </section>
          )}

          {/* ── Faculty Advisor: Pending Approvals ── */}
          {isFacultyAdvisor && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Pending Approvals</p>
                {!isLoadingApprovals && pendingBookings.length > 0 && (
                  <span className="px-3 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full">
                    {pendingBookings.length} pending
                  </span>
                )}
              </div>

              <a
                href="/approved-by-me"
                className="group mb-4 flex items-center justify-between p-4 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-md hover:border-transparent transition-all duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-emerald-50 text-emerald-500">
                    <CheckSquare size={18} strokeWidth={2.2} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">Approved by Me</h4>
                    <p className="text-xs text-gray-400">View and print bookings you have approved</p>
                  </div>
                </div>
                <ArrowRight size={14} className="text-gray-300 group-hover:text-gray-500 transition-colors" />
              </a>

              {isLoadingApprovals ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-lg text-gray-600 dark:text-gray-400">Loading pending bookings...</div>
                </div>
              ) : pendingBookings.length === 0 ? (
                <div className="p-8 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
                    <CheckCircle2 size={24} className="text-emerald-600" />
                  </div>
                  <p className="text-gray-600 dark:text-gray-200 font-medium mb-1">All Clear!</p>
                  <p className="text-sm text-gray-400">No pending bookings to approve. Great work!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {pendingBookings.map((booking) => {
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
                          className="p-5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-yellow-500"
                        >
                          <div className="flex items-start justify-between gap-4 mb-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">{booking.purpose}</h3>
                                <span className="px-2.5 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full flex-shrink-0">
                                  Stage {booking.approval_stage}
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
                                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Expand to approve/reject</p>
                                <div className={`text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
                                  ▼
                                </div>
                              </div>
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
                              <Calendar size={14} className="text-purple-500 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Dates</p>
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                                  {formatDateIST(booking.date)} → {formatDateIST(booking.end_date)}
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
                                  Event Dates
                                </label>
                                <div className="text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                                  {new Date(booking.date).toLocaleDateString('en-GB')} to {new Date(booking.end_date).toLocaleDateString('en-GB')}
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

                            {/* Approval Decision */}
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-blue-200 dark:border-blue-900 space-y-4">
                              <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                <Zap size={16} className="text-blue-500" />
                                Your Decision
                              </label>

                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Comments <span className="text-red-500">*</span>
                                  <span className="text-xs font-normal text-gray-500 ml-1">(required for rejection)</span>
                                </label>
                                <textarea
                                  value={approvalForms[booking.id]?.comments || ''}
                                  onChange={(e) => {
                                    initializeApprovalForm(booking.id);
                                    updateApprovalComments(booking.id, e.target.value);
                                  }}
                                  placeholder="Add approval comments or rejection reason..."
                                  rows={3}
                                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                />
                              </div>

                              <div className="flex gap-3">
                                <button
                                  onClick={() => {
                                    initializeApprovalForm(booking.id);
                                    handleApproveBooking(booking.id);
                                  }}
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors disabled:bg-green-400"
                                >
                                  <CheckCircle2 size={16} />
                                  {approvalForms[booking.id]?.isSubmitting ? 'Approving...' : '✓ Approve'}
                                </button>
                                <button
                                  onClick={() => {
                                    initializeApprovalForm(booking.id);
                                    handleRejectBooking(booking.id);
                                  }}
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:bg-red-400"
                                >
                                  <AlertOctagon size={16} />
                                  {approvalForms[booking.id]?.isSubmitting ? 'Rejecting...' : '✗ Reject'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <a
                href="/approved-by-me"
                className="group mt-4 flex items-center justify-between p-4 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-md hover:border-transparent transition-all duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-emerald-50 text-emerald-500">
                    <CheckSquare size={18} strokeWidth={2.2} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">Approved by Me</h4>
                    <p className="text-xs text-gray-400">View and print bookings you have approved</p>
                  </div>
                </div>
                <ArrowRight size={14} className="text-gray-300 group-hover:text-gray-500 transition-colors" />
              </a>
            </section>
          )}

          {/* ── Administration / SecurityHead: Pending Approvals ── */}
          {isSecurityOrAdministration && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Final-Stage Approvals</p>
                {!isLoadingApprovals && pendingBookings.length > 0 && (
                  <span className="px-3 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full">
                    {pendingBookings.length} pending
                  </span>
                )}
              </div>

              {isLoadingApprovals ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-lg text-gray-600 dark:text-gray-400">Loading pending approvals...</div>
                </div>
              ) : pendingBookings.length === 0 ? (
                <div className="p-8 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
                    <CheckCircle2 size={24} className="text-emerald-600" />
                  </div>
                  <p className="text-gray-600 dark:text-gray-200 font-medium mb-1">All Clear!</p>
                  <p className="text-sm text-gray-400">No pending approvals. Great work!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {pendingBookings.map((booking) => {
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
                          className="p-5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-yellow-500"
                        >
                          <div className="flex items-start justify-between gap-4 mb-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">{booking.purpose}</h3>
                                <span className="px-2.5 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full flex-shrink-0">
                                  Stage {booking.approval_stage}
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
                                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Expand to approve/reject</p>
                                <div className={`text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
                                  ▼
                                </div>
                              </div>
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
                              <Calendar size={14} className="text-purple-500 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Dates</p>
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                                  {formatDateIST(booking.date)} → {formatDateIST(booking.end_date)}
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
                                  Event Dates
                                </label>
                                <div className="text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                                  {new Date(booking.date).toLocaleDateString('en-GB')} to {new Date(booking.end_date).toLocaleDateString('en-GB')}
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

                            {/* Approval Decision */}
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-blue-200 dark:border-blue-900 space-y-4">
                              <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                <Zap size={16} className="text-blue-500" />
                                Your Decision
                              </label>

                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">
                                  Comments <span className="text-red-500">*</span>
                                  <span className="text-xs font-normal text-gray-500 ml-1">(required for rejection)</span>
                                </label>
                                <textarea
                                  value={approvalForms[booking.id]?.comments || ''}
                                  onChange={(e) => {
                                    initializeApprovalForm(booking.id);
                                    updateApprovalComments(booking.id, e.target.value);
                                  }}
                                  placeholder="Add approval comments or rejection reason..."
                                  rows={3}
                                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                />
                              </div>

                              <div className="flex gap-3">
                                <button
                                  onClick={() => {
                                    initializeApprovalForm(booking.id);
                                    handleApproveBooking(booking.id);
                                  }}
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors disabled:bg-green-400"
                                >
                                  <CheckCircle2 size={16} />
                                  {approvalForms[booking.id]?.isSubmitting ? 'Approving...' : '✓ Approve'}
                                </button>
                                <button
                                  onClick={() => {
                                    initializeApprovalForm(booking.id);
                                    handleRejectBooking(booking.id);
                                  }}
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:bg-red-400"
                                >
                                  <AlertOctagon size={16} />
                                  {approvalForms[booking.id]?.isSubmitting ? 'Rejecting...' : '✗ Reject'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ── Student Welfare: Pending Approvals & Proposals ── */}
          {isStudentWelfare && (
            <>
            <section>
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Pending Approvals</p>
                {!isLoadingApprovals && pendingBookings.length > 0 && (
                  <span className="px-3 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full">
                    {pendingBookings.length} pending
                  </span>
                )}
              </div>

              {isLoadingApprovals ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-lg text-gray-600 dark:text-gray-400">Loading pending bookings...</div>
                </div>
              ) : pendingBookings.length === 0 ? (
                <div className="p-8 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
                    <CheckCircle2 size={24} className="text-emerald-600" />
                  </div>
                  <p className="text-gray-600 dark:text-gray-200 font-medium mb-1">All Clear!</p>
                  <p className="text-sm text-gray-400">No pending bookings to approve. Great work!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {pendingBookings.map((booking) => {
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
                          className="p-5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-yellow-500"
                        >
                          <div className="flex items-start justify-between gap-4 mb-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">{booking.purpose}</h3>
                                <span className="px-2.5 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full flex-shrink-0">
                                  Stage {booking.approval_stage}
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
                                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Expand to approve/reject</p>
                                <div className={`text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
                                  ▼
                                </div>
                              </div>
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
                              <Calendar size={14} className="text-purple-500 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Dates</p>
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                                  {formatDateIST(booking.date)} → {formatDateIST(booking.end_date)}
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
                                  Event Dates
                                </label>
                                <div className="text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                                  {new Date(booking.date).toLocaleDateString('en-GB')} to {new Date(booking.end_date).toLocaleDateString('en-GB')}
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

                            {/* Approval Decision */}
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-blue-200 dark:border-blue-900 space-y-4">
                              <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                <Zap size={16} className="text-blue-500" />
                                Your Decision
                              </label>

                              <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">
                                  Comments <span className="text-red-500">*</span>
                                  <span className="text-xs font-normal text-gray-500 dark:text-gray-400 ml-1">(required for rejection)</span>
                                </label>
                                <textarea
                                  value={approvalForms[booking.id]?.comments || ''}
                                  onChange={(e) => {
                                    initializeApprovalForm(booking.id);
                                    updateApprovalComments(booking.id, e.target.value);
                                  }}
                                  placeholder="Add approval comments or rejection reason..."
                                  rows={3}
                                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                />
                              </div>

                              <div className="flex gap-3">
                                <button
                                  onClick={() => {
                                    initializeApprovalForm(booking.id);
                                    handleApproveBooking(booking.id);
                                  }}
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors disabled:bg-green-400"
                                >
                                  <CheckCircle2 size={16} />
                                  {approvalForms[booking.id]?.isSubmitting ? 'Approving...' : '✓ Approve'}
                                </button>
                                <button
                                  onClick={() => {
                                    initializeApprovalForm(booking.id);
                                    handleRejectBooking(booking.id);
                                  }}
                                  disabled={approvalForms[booking.id]?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:bg-red-400"
                                >
                                  <AlertOctagon size={16} />
                                  {approvalForms[booking.id]?.isSubmitting ? 'Rejecting...' : '✗ Reject'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ── Student Welfare: Pending Proposals ── */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Pending Proposals</p>
                {!isLoadingProposals && pendingProposals.length > 0 && (
                  <span className="px-3 py-1 bg-purple-100 text-purple-800 text-xs font-bold rounded-full">
                    {pendingProposals.length} pending
                  </span>
                )}
              </div>

              {isLoadingProposals ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-lg text-gray-600 dark:text-gray-400">Loading pending proposals...</div>
                </div>
              ) : pendingProposals.length === 0 ? (
                <div className="p-8 bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
                    <CheckCircle2 size={24} className="text-emerald-600" />
                  </div>
                  <p className="text-gray-600 dark:text-gray-200 font-medium mb-1">No Pending Proposals</p>
                  <p className="text-sm text-gray-400">There are no proposals awaiting review.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {pendingProposals.map((proposal) => {
                    const isExpanded = expandedProposalIds.has(proposal.id);
                    const toggleExpand = () => {
                      setExpandedProposalIds(prev => {
                        const s = new Set(prev);
                        if (s.has(proposal.id)) {
                          s.delete(proposal.id);
                        } else {
                          s.add(proposal.id);
                          loadAcceptedWindow(proposal.id);
                        }
                        return s;
                      });
                    };
                    const formState = proposalForms[proposal.id];
                    return (
                      <div
                        key={proposal.id}
                        className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden hover:shadow-md transition-shadow"
                      >
                        <div
                          onClick={toggleExpand}
                          className="p-5 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border-l-4 border-purple-500"
                        >
                          <div className="flex items-start justify-between gap-4 mb-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">{proposal.name}</h3>
                                <span className="px-2.5 py-1 bg-purple-100 text-purple-800 text-xs font-bold rounded-full flex-shrink-0">
                                  Proposal
                                </span>
                              </div>
                              <p className="text-sm text-gray-600 dark:text-gray-300 mb-1">
                                <span className="font-medium">Submitted by:</span> {proposal.user_username}
                              </p>
                                {proposal.user_club_name && (
                                  <p className="text-sm text-gray-600 dark:text-gray-300 mb-1">
                                    <span className="font-medium">Club:</span> {proposal.user_club_name}
                                  </p>
                                )}
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <div className="text-right">
                                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1">Expand to approve/reject</p>
                                <div className={`text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▼</div>
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2">
                              <Calendar size={14} className="text-purple-500 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Requested Date</p>
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                                  {new Date(proposal.requested_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Clock size={14} className="text-green-500 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">Duration</p>
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{proposal.duration_in_minutes} min</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Users size={14} className="text-orange-500 flex-shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 dark:text-gray-400">Attendees</p>
                                <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{proposal.attendees}</p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 p-5 space-y-4">
                            {/* Requested Date Highlight */}
                            <div>
                              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase mb-2">📅 Requested Date & Time</p>
                              <TimeHighlight date={proposal.requested_date} showDate={true} />
                            </div>

                            {/* Stats Cards in Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                              <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
                                <span className="text-xs font-medium text-gray-600 uppercase block mb-1">Duration</span>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{proposal.duration_in_minutes}</p>
                                <p className="text-xs text-gray-500">minutes</p>
                              </div>
                              <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
                                <span className="text-xs font-medium text-gray-600 uppercase block mb-1">Attendees</span>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{proposal.attendees}</p>
                                <p className="text-xs text-gray-500">people</p>
                              </div>
                              <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-800">
                                <span className="text-xs font-medium text-gray-600 uppercase block mb-1">Status</span>
                                <p className="text-sm font-bold text-gray-900 dark:text-white">{STATUS_LABELS[proposal.status]}</p>
                              </div>
                            </div>

                            {proposal.description && (
                              <div>
                                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider block mb-2">Description</label>
                                <p className="text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-900 p-3 rounded-lg border border-gray-100 dark:border-gray-800">{proposal.description}</p>
                              </div>
                            )}

                            {proposal.attachment_url && (
                              <div className="p-3 bg-gray-50 dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-800">
                                <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase mb-2">Attached PDF</p>
                                <div className="flex flex-wrap gap-3">
                                  <a
                                    href={proposal.attachment_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline"
                                  >
                                    View PDF
                                  </a>
                                  <a
                                    href={proposal.attachment_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download
                                    className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline"
                                  >
                                    Download PDF
                                  </a>
                                </div>
                              </div>
                            )}

                            <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded border border-blue-200 dark:border-blue-900">
                              <p className="text-xs font-medium text-blue-700 dark:text-blue-300 uppercase mb-2">Scheduled events in 2-week window</p>
                              {acceptedWindowLoadingByProposalId[proposal.id] ? (
                                <p className="text-sm text-blue-700 dark:text-blue-300">Checking nearby accepted proposals...</p>
                              ) : acceptedWindowErrorByProposalId[proposal.id] ? (
                                <p className="text-sm text-red-700">Could not check nearby scheduled events right now. Please try again.</p>
                              ) : acceptedWindowByProposalId[proposal.id]?.accepted_proposals && acceptedWindowByProposalId[proposal.id]!.accepted_proposals.length > 0 ? (
                                <div className="space-y-2">
                                  {acceptedWindowByProposalId[proposal.id]!.accepted_proposals.map((accepted) => (
                                    <div key={accepted.id} className="p-2 bg-white dark:bg-gray-900 rounded border border-blue-100 dark:border-blue-900">
                                      <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{accepted.name}</p>
                                      <p className="text-xs text-gray-600 dark:text-gray-300">
                                        {new Date(accepted.requested_date).toLocaleString('en-GB')} · {accepted.duration_in_minutes} min · {accepted.attendees} attendees
                                      </p>
                                      <p className="text-xs text-gray-500 dark:text-gray-400">
                                        By {accepted.user_username}{accepted.user_club_name ? ` · Club: ${accepted.user_club_name}` : ''}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-sm text-blue-700 dark:text-blue-300">No scheduled events in the 2-week window around this requested date.</p>
                              )}
                            </div>
                            <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-purple-200 dark:border-purple-900 space-y-4">
                              <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                <Zap size={16} className="text-purple-500" />
                                Your Decision
                              </label>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">
                                  Rejection Reason <span className="text-red-500">*</span>
                                  <span className="text-xs font-normal text-gray-500 dark:text-gray-400 ml-1">(required for rejection)</span>
                                </label>
                                <textarea
                                  value={formState?.reason ?? ''}
                                  onChange={(e) => setProposalForms(prev => ({ ...prev, [proposal.id]: { reason: e.target.value, isSubmitting: prev[proposal.id]?.isSubmitting ?? false } }))}
                                  placeholder="Provide a reason if rejecting..."
                                  rows={3}
                                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                  disabled={formState?.isSubmitting}
                                />
                              </div>
                              <div className="flex gap-3">
                                <button
                                  onClick={() => handleApproveProposal(proposal.id)}
                                  disabled={formState?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors disabled:bg-green-400"
                                >
                                  <CheckCircle2 size={16} />
                                  {formState?.isSubmitting ? 'Approving...' : '✓ Approve'}
                                </button>
                                <button
                                  onClick={() => handleRejectProposal(proposal.id)}
                                  disabled={formState?.isSubmitting}
                                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 transition-colors disabled:bg-red-400"
                                >
                                  <AlertOctagon size={16} />
                                  {formState?.isSubmitting ? 'Rejecting...' : '✗ Reject'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            </>
          )}

          {isClubMember && (importantMessagesLoading || importantMessages.length > 0) && (
            <section className="bg-white dark:bg-gray-900 rounded-2xl border border-red-100 dark:border-red-900 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-red-100 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertOctagon size={18} className="text-red-600" />
                  <p className="text-sm font-bold text-red-800 dark:text-red-200 uppercase tracking-wider">Important Messages</p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                {importantMessagesLoading ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">Loading important messages...</p>
                ) : (
                  importantMessages.map((item) => (
                    <div key={item.id} className="p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <h4 className="text-sm font-bold text-gray-900 dark:text-white">{item.title}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${item.priority === 2 ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-200'}`}>
                          {item.priority_label}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 dark:text-gray-200 whitespace-pre-wrap">{item.message}</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{new Date(item.created_at).toLocaleString()}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {isClubMember && (
            <section>
              <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-4">Club</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <a
                  href="/edit-club-details"
                  className="group flex flex-col h-full p-5 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center mb-3 bg-blue-50 text-blue-500 transition-transform duration-200 group-hover:scale-110">
                    <Building2 size={20} strokeWidth={2} />
                  </div>
                  <div className="grow">
                    <h4 className="text-sm font-bold text-gray-900">Edit Club Details</h4>
                    <p className="text-xs text-gray-400 mt-1 mb-3">Update your club information</p>
                    
                    {/* Club Info */}
                    <div className="space-y-2.5">
                      <div>
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Club Name</p>
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{club?.name || 'No club assigned'}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Description</p>
                        <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">{club?.description || 'Add a description for your club'}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                    <ArrowRight size={14} />
                  </div>
                </a>

                {userLatestBooking ? (
                  <a
                    href={`/my-bookings`}
                    className="group flex flex-col h-full p-5 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Latest Booking Request</p>
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-50 text-indigo-500 transition-transform duration-200">
                        <CalendarCheck size={20} strokeWidth={2} />
                      </div>
                    </div>
                    <div className="grow">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white truncate">{userLatestBooking.venue_name}</h4>
                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 truncate">{userLatestBooking.purpose}</p>
                      <ApprovalTimeline booking={userLatestBooking} />
                    </div>
                    <div className="mt-3 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                      <ArrowRight size={14} />
                    </div>
                  </a>
                ) : (
                  <div className="flex flex-col h-full p-5 bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Latest Request</p>
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-gray-100 dark:bg-gray-800 text-gray-400">
                        <BookOpen size={20} strokeWidth={2} />
                      </div>
                    </div>
                    <div className="grow">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white">No Bookings Yet</h4>
                      <p className="text-xs text-gray-400 mt-1">Create your first booking to track approval stages.</p>
                    </div>
                  </div>
                )}
                <a
                  href="/approved-bookings"
                  className="group flex flex-col h-full p-5 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm hover:shadow-lg hover:border-transparent transition-all duration-200 hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Fully Approved Bookings</p>
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-emerald-50 text-emerald-600 transition-transform duration-200 group-hover:scale-110">
                      <CheckCircle2 size={20} strokeWidth={2} />
                    </div>
                  </div>
                  <div className="grow">
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">Approved Booking Details</h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      View all your completely approved bookings with duration, equipment, approvals, and stage comments.
                    </p>
                  </div>
                  <div className="mt-3 flex justify-end text-gray-300 group-hover:text-gray-500 transition-colors">
                    <ArrowRight size={14} />
                  </div>
                </a>
              </div>
            </section>
          )}

          {/* ── Approved Bookings Schedule ── */}
          {canSeeDailySchedule && (
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-gray-100 dark:border-gray-800">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-4">
                  <ClipboardList size={20} className="text-emerald-500" />
                  Approved Bookings Schedule
                </h3>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                    <button
                      onClick={() => setScheduleMode('day')}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold capitalize ${scheduleMode === 'day' ? 'bg-black text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-400'}`}
                    >
                      Day
                    </button>
                    <button
                      onClick={() => setScheduleMode('week')}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold capitalize ${scheduleMode === 'week' ? 'bg-black text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-400'}`}
                    >
                      Next 7 Days
                    </button>
                  </div>
                  {scheduleMode === 'day' && (
                    <>
                      <input
                        type="date"
                        value={scheduleDate}
                        onChange={e => setScheduleDate(e.target.value)}
                        className="px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        onClick={() => setScheduleDate(new Date().toISOString().split('T')[0])}
                        className="px-3 py-1.5 text-xs font-bold bg-neutral-900 text-white rounded-lg whitespace-nowrap"
                      >
                        Today
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="p-6">
                {scheduleMode === 'day' ? (
                  dayScheduleBookings.length === 0 ? (
                    <p className="text-sm text-gray-400 dark:text-gray-500 text-center py-8">No approved bookings for this date.</p>
                  ) : (
                    <div className="space-y-3">
                      {dayScheduleBookings.map(b => <BookingScheduleCard key={b.id} booking={b} />)}
                    </div>
                  )
                ) : (
                  <div className="space-y-6">
                    {weekScheduleBookings.map(({ date, bookings: dayBookings }) => (
                      <div key={date}>
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            date === todayStr ? 'bg-blue-100 text-blue-700' : 'bg-neutral-100 text-neutral-600'
                          }`}>
                            {new Date(date + 'T00:00:00').toLocaleDateString('en-GB', {
                              weekday: 'long', month: 'short', day: 'numeric',
                            })}
                            {date === todayStr && ' · Today'}
                          </span>
                          <span className="text-xs text-gray-400">
                            {dayBookings.length} booking{dayBookings.length !== 1 ? 's' : ''}
                          </span>
                        </div>
                        {dayBookings.length === 0 ? (
                          <p className="text-xs text-gray-300 pl-1">No approved bookings</p>
                        ) : (
                          <div className="space-y-2">
                            {dayBookings.map(b => <BookingScheduleCard key={b.id} booking={b} />)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ── Venue Booking Calendar ── */}
          <section className="bg-white dark:bg-gray-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-neutral-100 dark:border-neutral-800">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-4">
                Venue Booking Calendar
              </h3>
              <div className='flex flex-col sm:flex-row flex-wrap items-start sm:items-center justify-between gap-3 sm:gap-4'>
                <div className='flex bg-neutral-100 dark:bg-gray-800 p-1 rounded-xl w-full sm:w-auto'>
                  {(['month', 'week', 'day'] as const).map((view) => (
                    <button
                      key={view}
                      onClick={() => setViewType(view)}
                      className={`flex-1 sm:flex-none px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold capitalize ${viewType === view ? 'bg-black text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-300'}`}
                    >
                      {view}
                    </button>
                  ))}
                </div>
                <div className='flex items-center gap-2 sm:gap-4 w-full sm:w-auto'>
                  <h2 className='text-xs sm:text-sm font-bold text-neutral-800 dark:text-neutral-100 truncate'>
                    {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                  </h2>
                  <div className='flex gap-1'>
                    <button onClick={goToPrevious} className='p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg'><ChevronLeft size={16} /></button>
                    <button onClick={goToToday} className='px-2 sm:px-3 py-1.5 text-xs font-bold bg-neutral-900 text-white rounded-lg whitespace-nowrap'>Today</button>
                    <button onClick={goToNext} className='p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg'><ChevronRight size={16} /></button>
                  </div>
                </div>
              </div>
            </div>

            <div className='p-2 md:p-3 overflow-x-auto'>
              {viewType === 'month' && (
                <div className='grid grid-cols-7 border-l border-t border-neutral-100 dark:border-neutral-800 rounded-xl overflow-hidden min-w-min'>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                    <div key={d} className='text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase p-2 md:p-4 border-r border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 w-12 md:w-auto'>{d}</div>
                  ))}
                  {renderMonthView()}
                </div>
              )}
              {viewType === 'week' && renderWeekView()}
              {viewType === 'day' && renderDayView()}
            </div>

            {/* Calendar legend */}
            {canManageBlockedPeriods && blockedPeriods.length > 0 && (
              <div className="px-6 pb-4 flex items-center gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-100 inline-block" />Booking</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-red-100 inline-block" />Blocked period</span>
              </div>
            )}
          </section>

          {/* ── Blocked Period Management ── */}
          {canManageBlockedPeriods && (
            <section className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-gray-100 dark:border-gray-800">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert size={20} className="text-red-500" />
                  Blocked Period Management
                </h3>
                <p className="text-sm text-gray-400 mt-1">Block date ranges globally or for a specific venue to prevent new bookings.</p>
              </div>

              {/* Add new global blocked period */}
              <div className="p-6 border-b border-gray-100 dark:border-gray-800">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-3">Add Global Blocked Period</p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    placeholder="Period name (e.g. Exam Week)"
                    value={newPeriod.name}
                    onChange={e => setNewPeriod(p => ({ ...p, name: e.target.value }))}
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="date"
                    value={newPeriod.start_date}
                    onChange={e => setNewPeriod(p => ({ ...p, start_date: e.target.value }))}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="date"
                    value={newPeriod.end_date}
                    onChange={e => setNewPeriod(p => ({ ...p, end_date: e.target.value }))}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={handleCreateBlockedPeriod}
                    disabled={periodLoading || !newPeriod.name || !newPeriod.start_date || !newPeriod.end_date}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Plus size={16} />
                    {periodLoading ? 'Adding…' : 'Add'}
                  </button>
                </div>
              </div>

              {/* Existing global blocked periods */}
              <div className="p-6">
                {blockedPeriods.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No global blocked periods configured.</p>
                ) : (
                  <div className="space-y-2">
                    {blockedPeriods.map(period => (
                      <div key={period.id} className="flex items-center justify-between p-3 bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900 rounded-xl">
                        <div className="flex items-center gap-3">
                          <ShieldAlert size={16} className="text-red-400 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{period.name}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{period.start_date} → {period.end_date}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteBlockedPeriod(period.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-100 dark:hover:bg-red-950 rounded-lg transition-colors"
                          title="Delete blocked period"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add new venue blocked period */}
              <div className="p-6 border-y border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950">
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-3">Add Venue Blocked Period</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <select
                    value={newVenuePeriod.venue}
                    onChange={e => setNewVenuePeriod(p => ({ ...p, venue: e.target.value }))}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select venue</option>
                    {venues.map(v => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Reason (e.g. Maintenance)"
                    value={newVenuePeriod.name}
                    onChange={e => setNewVenuePeriod(p => ({ ...p, name: e.target.value }))}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="date"
                    value={newVenuePeriod.start_date}
                    onChange={e => setNewVenuePeriod(p => ({ ...p, start_date: e.target.value }))}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="date"
                    value={newVenuePeriod.end_date}
                    onChange={e => setNewVenuePeriod(p => ({ ...p, end_date: e.target.value }))}
                    className="px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={handleCreateVenueBlockedPeriod}
                    disabled={venuePeriodLoading || !newVenuePeriod.venue || !newVenuePeriod.name || !newVenuePeriod.start_date || !newVenuePeriod.end_date}
                    className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Plus size={16} />
                    {venuePeriodLoading ? 'Adding…' : 'Add'}
                  </button>
                </div>
              </div>

              {/* Existing venue blocked periods */}
              <div className="p-6">
                {venueBlockedPeriods.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">No venue-specific blocked periods configured.</p>
                ) : (
                  <div className="space-y-2">
                    {venueBlockedPeriods.map(period => (
                      <div key={period.id} className="flex items-center justify-between p-3 bg-orange-50 border border-orange-100 rounded-xl">
                        <div className="flex items-center gap-3">
                          <ShieldAlert size={16} className="text-orange-400 flex-shrink-0" />
                          <div>
                            <p className="text-sm font-semibold text-gray-800">{period.venue_name} · {period.name}</p>
                            <p className="text-xs text-gray-500">{period.start_date} → {period.end_date}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteVenueBlockedPeriod(period.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                          title="Delete venue blocked period"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

        </main>
      </div>
    </ProtectedRoute>
  );
}
