'use client';

import { useEffect, useState, useMemo } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, VenueBooking, BOOKING_STATUS_LABELS, BookingStatus } from '@/services/bookingService';
import { useToast } from '@/hooks/useToast';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatDateIST, convertTo12HourFormat } from '@/lib/dateUtils';
import {
  Calendar,
  Clock,
  Users,
  CheckCircle2,
  CircleDashed,
  XCircle,
  Search,
  Filter,
  ShieldCheck,
  ArrowRight,
  ChevronRight,
  MapPin,
  AlertTriangle,
  Package,
  RefreshCw,
  Circle,
} from 'lucide-react';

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
      <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-4">Approval Timeline</p>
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
            <p className="text-xs font-medium text-gray-700 dark:text-gray-200 text-center leading-tight break-words max-w-full">
              {stage.name}
            </p>
            {stage.comment && (
              <p className="text-xs text-gray-500 dark:text-gray-400 text-center leading-tight break-words mt-1 line-clamp-2">
                {stage.comment}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default function MyBookingsPage() {
  const { addToast } = useToast();

  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<number | 'all'>('all');

  // Equipment revision editing
  const [editingEquipmentId, setEditingEquipmentId] = useState<number | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<number | null>(null);
  const [equipmentDraft, setEquipmentDraft] = useState<{
    banners_required: number;
    posters_required: number;
    display_boards_required: number;
    information_desk_required: number;
    audio_visual_required: number;
    other_equipment: string;
  } | null>(null);
  const [isSavingEquipment, setIsSavingEquipment] = useState(false);

  useEffect(() => {
    bookingService
      .getMyBookings()
      .then(setBookings)
      .catch(() => {
        addToast('error', 'Failed to Load', 'Could not load bookings');
      })
      .finally(() => setIsLoading(false));
  }, [addToast]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const match =
        b.purpose.toLowerCase().includes(search.toLowerCase()) ||
        b.venue_name.toLowerCase().includes(search.toLowerCase());

      return match && (statusFilter === 'all' || b.status === statusFilter);
    });
  }, [bookings, search, statusFilter]);

  const getStatusStyle = (status: number) => {
    const styles: Record<number, string> = {
      0: 'bg-amber-100 text-amber-700',
      1: 'bg-emerald-100 text-emerald-700',
      2: 'bg-rose-100 text-rose-700',
      3: 'bg-gray-100 text-gray-600',
    };
    return styles[status];
  };

  const openEquipmentEdit = (b: VenueBooking) => {
    setEditingEquipmentId(b.id);
    setEquipmentDraft({
      banners_required: b.banners_required,
      posters_required: b.posters_required,
      display_boards_required: b.display_boards_required,
      information_desk_required: b.information_desk_required,
      audio_visual_required: b.audio_visual_required,
      other_equipment: b.other_equipment,
    });
  };

  const handleSaveEquipment = async (bookingId: number) => {
    if (!equipmentDraft) return;
    setIsSavingEquipment(true);
    try {
      await bookingService.updateBooking(bookingId, equipmentDraft);
      const updated = await bookingService.getBooking(bookingId);
      setBookings((prev) => prev.map((b) => b.id === bookingId ? updated : b));
      setEditingEquipmentId(null);
      setEquipmentDraft(null);
      addToast('success', 'Equipment Updated', 'Your equipment requirements have been updated. Administration/Security Head will review them.');
    } catch {
      addToast('error', 'Update Failed', 'Could not update equipment requirements.');
    } finally {
      setIsSavingEquipment(false);
    }
  };

  const handleCancelBooking = async (bookingId: number) => {
    if (!window.confirm('Are you sure you want to cancel this booking?')) return;
    setCancellingBookingId(bookingId);
    try {
      await bookingService.cancelBooking(bookingId);
      setBookings((prev) =>
        prev.map((booking) =>
          booking.id === bookingId
            ? {
                ...booking,
                status: BookingStatus.CANCELLED,
                status_display: BOOKING_STATUS_LABELS[BookingStatus.CANCELLED],
              }
            : booking
        )
      );
      addToast('success', 'Booking Cancelled', 'Your booking has been marked as cancelled.');
    } catch (error) {
      const fallback = 'Could not cancel booking.';
      const message =
        (error as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;
      addToast('error', 'Cancel Failed', message);
    } finally {
      setCancellingBookingId(null);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 pb-20">
        <PageHeader title="My Bookings" />

        <section className='relative overflow-hidden py-8 md:py-12 px-4 md:px-8 lg:px-12 bg-blue-500'>
  {/* Abstract SVG Background Layer */}
  <div 
    className="absolute inset-0 opacity-20 pointer-events-none"
    style={{
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 400'%3E%3Cpath fill='%23ffffff' d='M0 400C200 400 300 0 500 0C700 0 800 400 800 400H0Z'/%3E%3C/svg%3E")`,
      backgroundSize: 'cover',
      backgroundPosition: 'bottom'
    }}
  />

  {/* Content Layer */}
  <div className="relative z-10 w-full max-w-2xl space-y-4">
    <h1 className='text-2xl md:text-3xl lg:text-4xl text-white tracking-tight'>
      Booking Overview
    </h1>
    <h1 className='text-base md:text-lg text-white'>
Manage your reservations and monitor your event approval pipeline.
    </h1>
    
    
  </div>
</section>

        <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-8 grid md:grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 md:gap-8 lg:gap-10">

          {/* LEFT COLUMN */}
          <div className="space-y-6">

            {/* SEARCH + FILTER */}
            <div className="bg-white dark:bg-gray-900 rounded-lg md:rounded-2xl border dark:border-gray-800 shadow-sm flex flex-col sm:flex-row sm:items-center p-2 gap-2 sm:gap-3">

              <div className="flex items-center gap-2 flex-1 px-3">
                <Search size={18} className="text-gray-400 flex-shrink-0" />

                <input
                  placeholder="Search bookings..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full py-2 sm:py-3 text-xs sm:text-sm outline-none bg-transparent text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500"
                />
              </div>

              <div className="flex items-center gap-2 sm:border-l sm:pl-4 px-3 sm:px-2 sm:pr-2">
                <Filter size={16} className="text-gray-400 flex-shrink-0" />

                <select
                  className="text-xs sm:text-sm bg-transparent dark:bg-gray-900 outline-none cursor-pointer text-gray-900 dark:text-gray-100"
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value === 'all' ? 'all' : Number(e.target.value)
                    )
                  }
                >
                  <option value="all" className="text-gray-900 dark:text-gray-100 dark:bg-gray-900">All</option>
                  <option value="0" className="text-gray-900 dark:text-gray-100 dark:bg-gray-900">Pending</option>
                  <option value="1" className="text-gray-900 dark:text-gray-100 dark:bg-gray-900">Approved</option>
                  <option value="2" className="text-gray-900 dark:text-gray-100 dark:bg-gray-900">Rejected</option>
                  <option value="3" className="text-gray-900 dark:text-gray-100 dark:bg-gray-900">Cancelled</option>
                </select>
              </div>
            </div>

            {/* BOOKINGS LIST */}
            <div className="space-y-5">

              {/* LOADING */}
              {isLoading &&
                [...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className="bg-white dark:bg-gray-900 h-32 md:h-40 rounded-lg md:rounded-2xl animate-pulse border dark:border-gray-800"
                  />
                ))}

              {/* EMPTY STATE */}
              {!isLoading && filteredBookings.length === 0 && (
                <div className="bg-white dark:bg-gray-900 p-6 md:p-12 rounded-lg md:rounded-2xl border dark:border-gray-800 text-center">
                  <Calendar size={32} className="mx-auto text-gray-300 mb-4" />
                  <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-2 text-base md:text-lg">
                    No bookings found
                  </h3>
                  <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400">
                    Try adjusting your search or filters.
                  </p>
                </div>
              )}

              {/* BOOKING CARDS */}
              {filteredBookings.map((b) => (
                <div
                  key={b.id}
                  className="bg-white dark:bg-gray-900 border dark:border-gray-800 rounded-2xl p-6 shadow-sm hover:shadow-md transition"
                >
                  {/* HEADER */}
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-4 sm:mb-5">

                    <div className="min-w-0">
                      <h3 className="font-semibold text-base sm:text-lg text-gray-900 dark:text-white truncate">
                        {b.purpose}
                      </h3>

                      <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 mt-1 truncate">
                        <MapPin size={12} className="flex-shrink-0" />
                        <span className="truncate">{b.venue_name}</span>
                      </div>
                    </div>

                    <span
                      className={`w-fit px-2 sm:px-3 py-1 text-xs rounded-full font-semibold flex-shrink-0 ${getStatusStyle(
                        b.status
                      )}`}
                    >
                      {BOOKING_STATUS_LABELS[b.status]}
                    </span>
                  </div>

                  {/* DETAILS */}
                  <div className="flex flex-wrap gap-2 sm:gap-3 mb-4 sm:mb-5">

                    <div className="flex items-center gap-1.5 sm:gap-2 bg-white dark:bg-gray-950 text-xs px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 font-medium text-gray-700 dark:text-gray-200">
                      <Calendar className="w-4 h-4" />
                      <span className="truncate">{formatDateIST(b.date)}</span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 bg-white dark:bg-gray-950 text-xs px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 font-medium text-gray-700 dark:text-gray-200">
                      <Clock className="w-4 h-4" />
                      <span>{convertTo12HourFormat(b.start_time)} - {convertTo12HourFormat(b.end_time)}</span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 bg-white dark:bg-gray-950 text-xs px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 font-medium text-gray-700 dark:text-gray-200">
                      <Users className="w-4 h-4" />
                      <span className="truncate">{b.attendees} Guests</span>
                    </div>

                  </div>

                  {/* APPROVAL TIMELINE */}
                  {b.workflow && b.workflow.length > 0 && (
                    <ApprovalTimeline booking={b} />
                  )}

                  {/* APPROVAL TRACKER LEGACY - Hidden if timeline is shown */}
                  {(!b.workflow || b.workflow.length === 0) && b.approvals?.length > 0 && (
                    <div className="bg-gray-50 dark:bg-gray-950 border dark:border-gray-800 rounded-lg md:rounded-xl p-2 sm:p-3 md:p-4 flex items-center gap-2 sm:gap-3 md:gap-4 overflow-x-auto mt-4">

                      {b.approvals.map((app, i) => (
                        <div
                          key={app.id}
                          className="flex items-center gap-1 sm:gap-2 flex-shrink-0"
                        >

                          {app.status === 1 ? (
                            <CheckCircle2
                              size={16}
                              className="text-emerald-500 flex-shrink-0"
                            />
                          ) : app.status === 2 ? (
                            <XCircle size={16} className="text-rose-500 flex-shrink-0" />
                          ) : (
                            <CircleDashed
                              size={16}
                              className="text-gray-400 flex-shrink-0"
                            />
                          )}

                          <div className="flex flex-col text-xs min-w-0">
                            <span className="font-medium text-gray-700 dark:text-gray-200 truncate">
                              {app.approver_username}
                            </span>

                            <span className="text-gray-400 dark:text-gray-500 uppercase text-[10px]">
                              {app.status_display}
                            </span>
                          </div>

                          {i < b.approvals.length - 1 && (
                            <ChevronRight size={12} className="text-gray-300 flex-shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* EQUIPMENT REVISION ALERT */}
                  {b.status === BookingStatus.PENDING && b.equipment_revisions?.length > 0 && (() => {
                    const latest = b.equipment_revisions[b.equipment_revisions.length - 1];
                    return editingEquipmentId === b.id ? (
                      /* Inline equipment edit form */
                      <div className="mt-4 border border-orange-200 bg-orange-50 rounded-xl p-4 space-y-4">
                        <div className="flex items-center gap-2 mb-1">
                          <Package size={16} className="text-orange-600" />
                          <p className="text-sm font-semibold text-orange-800">Update Equipment Requirements</p>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {(
                            [
                              { label: 'Banners', key: 'banners_required' },
                              { label: 'Posters', key: 'posters_required' },
                              { label: 'Display Boards', key: 'display_boards_required' },
                              { label: 'Information Desk', key: 'information_desk_required' },
                              { label: 'Audio / Visual', key: 'audio_visual_required' },
                            ] as const
                          ).map(({ label, key }) => (
                            <div key={key} className="space-y-1">
                              <label className="text-xs font-medium text-gray-600 dark:text-gray-300">{label}</label>
                              <input
                                type="number"
                                min={0}
                                value={equipmentDraft?.[key] ?? 0}
                                onChange={(e) =>
                                  setEquipmentDraft((d) =>
                                    d ? { ...d, [key]: Math.max(0, parseInt(e.target.value) || 0) } : d
                                  )
                                }
                                className="w-full px-3 py-2 text-sm border border-orange-200 dark:border-orange-900 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-orange-400"
                                disabled={isSavingEquipment}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Other Equipment</label>
                          <textarea
                            rows={2}
                            value={equipmentDraft?.other_equipment ?? ''}
                            onChange={(e) =>
                              setEquipmentDraft((d) => (d ? { ...d, other_equipment: e.target.value } : d))
                            }
                            className="w-full px-3 py-2 text-sm border border-orange-200 dark:border-orange-900 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none"
                            disabled={isSavingEquipment}
                          />
                        </div>
                        <div className="flex gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => { setEditingEquipmentId(null); setEquipmentDraft(null); }}
                            disabled={isSavingEquipment}
                            className="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEquipment(b.id)}
                            disabled={isSavingEquipment}
                            className="px-4 py-1.5 text-xs bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:bg-orange-400 transition-colors font-semibold"
                          >
                            {isSavingEquipment ? 'Saving…' : 'Save Changes'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Collapsed alert banner */
                      <div className="mt-4 flex flex-col sm:flex-row sm:items-start gap-3 border border-orange-200 bg-orange-50 rounded-xl p-3 sm:p-4">
                        <AlertTriangle size={18} className="text-orange-500 flex-shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-orange-800">Administration/Security Head requested equipment changes</p>
                          <p className="text-xs text-orange-700 mt-0.5 italic">&ldquo;{latest.reason}&rdquo;</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEquipmentEdit(b)}
                          className="flex items-center gap-1 text-xs font-semibold text-orange-700 bg-orange-100 hover:bg-orange-200 border border-orange-300 px-3 py-1.5 rounded-lg flex-shrink-0 transition-colors"
                        >
                          Update Equipment <ArrowRight size={12} />
                        </button>
                      </div>
                    );
                  })()}

                  {(b.status === BookingStatus.PENDING || b.status === BookingStatus.APPROVED) && (
                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b.id)}
                        disabled={cancellingBookingId === b.id}
                        className="px-4 py-2 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:bg-rose-400 transition-colors"
                      >
                        {cancellingBookingId === b.id ? 'Cancelling...' : 'Cancel Booking'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT SIDEBAR */}
          <aside className="hidden lg:block lg:sticky lg:top-24 space-y-6">

            

            {/* POLICY */}
            <div className="bg-blue-500 p-6 lg:p-7 rounded-2xl lg:rounded-3xl text-white shadow-lg">
              <ShieldCheck size={28} className="text-blue-200 mb-4" />

              <h4 className="font-semibold mb-2 text-base lg:text-lg">Booking Policy</h4>

              <p className="text-xs lg:text-sm text-blue-100 mb-6">
                All event proposals must be submitted at least
                48 hours before the requested booking date.
              </p>

              <div className="flex items-center gap-2 text-xs font-semibold cursor-pointer hover:underline">
                Read full policy
                <ArrowRight size={14} />
              </div>
            </div>

          </aside>
        </main>
      </div>
    </ProtectedRoute>
  );
}