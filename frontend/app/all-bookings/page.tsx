'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, VenueBooking, BookingStatus, BookingEventType, BOOKING_STATUS_LABELS, EVENT_TYPE_LABELS } from '@/services/bookingService';
import { venueService, Venue } from '@/services/venueService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { formatDateIST, formatTimeIST } from '@/lib/dateUtils';

const ALLOWED_ROLES = ['Admin', 'StudentWelfare', 'StudentCouncil'];

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const STATUS_FILTERS = [
  { label: 'All', value: null },
  { label: 'Pending', value: BookingStatus.PENDING },
  { label: 'Approved', value: BookingStatus.APPROVED },
  { label: 'Rejected', value: BookingStatus.REJECTED },
  { label: 'Cancelled', value: BookingStatus.CANCELLED },
];

export default function AllBookingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<BookingStatus | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState<BookingEventType | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [venues, setVenues] = useState<Venue[]>([]);
  const [editingVenueBookingId, setEditingVenueBookingId] = useState<number | null>(null);
  const [selectedVenueId, setSelectedVenueId] = useState<number | ''>('');
  const [changeReason, setChangeReason] = useState('');
  const [isChangingVenue, setIsChangingVenue] = useState(false);

  const roleName = getRoleName(user?.role);
  const hasAccess = ALLOWED_ROLES.includes(roleName);
  const canChangeVenue = roleName === 'Admin' || roleName === 'StudentCouncil';
  const isAdmin = roleName === 'Admin';

  useEffect(() => {
    if (user && !hasAccess) {
      router.push('/dashboard');
      return;
    }
    if (!user) return;

    const fetchBookings = async () => {
      try {
        setIsLoading(true);
        const [data, venuesData] = await Promise.all([
          bookingService.getAllBookings(),
          venueService.getAllVenues(),
        ]);
        setBookings(data);
        setVenues(venuesData);
      } catch {
        addToast('error', 'Failed to Load', 'Could not load bookings. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchBookings();
  }, [user, hasAccess, addToast, router]);

  const getStatusColor = (status: number): string => {
    switch (status) {
      case BookingStatus.PENDING: return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case BookingStatus.APPROVED: return 'bg-green-100 text-green-800 border-green-300';
      case BookingStatus.REJECTED: return 'bg-red-100 text-red-800 border-red-300';
      case BookingStatus.CANCELLED: return 'bg-gray-100 text-gray-800 border-gray-300';
      default: return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const filtered = bookings.filter((b) => {
    if (statusFilter !== null && b.status !== statusFilter) return false;
    if (eventTypeFilter !== '' && b.event_type !== eventTypeFilter) return false;
    if (dateFrom && b.end_date < dateFrom) return false;
    if (dateTo && b.date > dateTo) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matches =
        b.purpose.toLowerCase().includes(q) ||
        b.venue_name.toLowerCase().includes(q) ||
        b.requester_username.toLowerCase().includes(q) ||
        (b.club_name?.toLowerCase().includes(q) ?? false) ||
        (b.description?.toLowerCase().includes(q) ?? false);
      if (!matches) return false;
    }
    return true;
  });

  // Used for status tab counts — respects all filters except the status filter itself
  const filteredWithoutStatus = bookings.filter((b) => {
    if (eventTypeFilter !== '' && b.event_type !== eventTypeFilter) return false;
    if (dateFrom && b.end_date < dateFrom) return false;
    if (dateTo && b.date > dateTo) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matches =
        b.purpose.toLowerCase().includes(q) ||
        b.venue_name.toLowerCase().includes(q) ||
        b.requester_username.toLowerCase().includes(q) ||
        (b.club_name?.toLowerCase().includes(q) ?? false) ||
        (b.description?.toLowerCase().includes(q) ?? false);
      if (!matches) return false;
    }
    return true;
  });

  const hasActiveFilters = searchQuery || eventTypeFilter !== '' || dateFrom || dateTo;

  const clearFilters = () => {
    setSearchQuery('');
    setEventTypeFilter('');
    setDateFrom('');
    setDateTo('');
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
      addToast('success', 'Venue Updated', 'Booking venue changed and stakeholders notified.');
      cancelVenueEdit();
    } catch (error) {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      addToast('error', 'Update Failed', message || 'Could not change venue.');
    } finally {
      setIsChangingVenue(false);
    }
  };

  const handleDeleteApprovedBooking = async (bookingId: number) => {
    const confirmed = window.confirm('Delete this approved booking permanently? This cannot be undone.');
    if (!confirmed) return;

    try {
      await bookingService.deleteApprovedBooking(bookingId);
      setBookings(prev => prev.filter(item => item.id !== bookingId));
      addToast('success', 'Booking Deleted', 'Approved booking was permanently deleted from the system.');
    } catch (error) {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      addToast('error', 'Delete Failed', message || 'Could not permanently delete booking.');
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
                <h1 className="text-3xl font-bold text-gray-800 dark:text-white">All Bookings</h1>
                <p className="text-gray-600 dark:text-gray-400">Overview of all venue booking requests</p>
              </div>
              <Link
                href="/dashboard"
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              >
                Dashboard
              </Link>
            </div>
          </div>
        </header>

        {/* Search & Filters */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-3">
          {/* Search bar */}
          <div className="flex gap-3">
            <input
              type="text"
              placeholder="Search by purpose, venue, requester, club..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100"
            />
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>

          {/* Secondary filters row */}
          <div className="flex gap-3 flex-wrap">
            <select
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value === '' ? '' : Number(e.target.value) as BookingEventType)}
              className="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All event types</option>
              {Object.entries(EVENT_TYPE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">From</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">To</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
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
                  <span className="ml-1 text-xs opacity-75">
                    ({value === null
                      ? filteredWithoutStatus.length
                      : filteredWithoutStatus.filter(b => b.status === value).length})
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-lg text-gray-600 dark:text-gray-400">Loading bookings...</div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-gray-900 rounded-lg shadow">
              <p className="text-gray-600 dark:text-gray-400">
                {hasActiveFilters || statusFilter !== null ? 'No bookings match your filters.' : 'No bookings found.'}
              </p>
              {(hasActiveFilters || statusFilter !== null) && (
                <button
                  onClick={() => { clearFilters(); setStatusFilter(null); }}
                  className="mt-3 text-sm text-blue-600 hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((booking) => (
                <div
                  key={booking.id}
                  className="bg-white dark:bg-gray-900 rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow"
                >
                  <div className="p-6">
                    {/* Header Row */}
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-xl font-semibold text-gray-800 dark:text-white">{booking.purpose}</h3>
                        <p className="text-gray-600 dark:text-gray-400">{booking.venue_name}</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                          Requested by: <span className="font-medium text-gray-700 dark:text-gray-200">{booking.requester_username}</span>
                          {booking.club_name && (
                            <span className="ml-2 text-gray-500 dark:text-gray-400">· {booking.club_name}</span>
                          )}
                        </p>
                      </div>
                      <div className={`px-3 py-1 rounded-full border text-sm font-medium ${getStatusColor(booking.status)}`}>
                        {BOOKING_STATUS_LABELS[booking.status]}
                      </div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                      <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase block mb-2">Event Type</span>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{booking.event_type_display}</p>
                      </div>
                      <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase block mb-2">Date Range</span>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                          {formatDateIST(booking.date)} → {formatDateIST(booking.end_date)}
                        </p>
                      </div>
                      <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase block mb-2">Time (IST)</span>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                          {booking.start_time} - {booking.end_time}
                        </p>
                      </div>
                      <div className="bg-white dark:bg-gray-900 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                        <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase block mb-2">Attendees</span>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{booking.attendees}</p>
                      </div>
                    </div>

                    {/* Description */}
                    {booking.description && (
                      <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">
                        <p className="text-sm text-gray-700 dark:text-gray-200">{booking.description}</p>
                      </div>
                    )}

                    {/* Proposal Info */}
                    {booking.proposal_name && (
                      <div className="mb-4 text-sm text-gray-600 dark:text-gray-400">
                        <strong>Proposal:</strong> {booking.proposal_name}
                      </div>
                    )}

                    {/* Approval Workflow */}
                    {booking.approvals && booking.approvals.length > 0 && (
                      <div className="border-t pt-4">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-3">Approval Status:</p>
                        <div className="space-y-2">
                          {booking.approvals.map((approval) => (
                            <div key={approval.id} className="flex items-center gap-2">
                              <div className="flex-1">
                                <span className="text-sm text-gray-600 dark:text-gray-300">
                                  Stage {approval.stage}: {approval.approver_username} —{' '}
                                  <span className="font-medium">{approval.status_display}</span>
                                </span>
                                {approval.comments && (
                                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">&quot;{approval.comments}&quot;</p>
                                )}
                                {approval.approval_date && (
                                  <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {new Date(approval.approval_date).toLocaleString('en-GB')}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Created timestamp */}
                    <div className="border-t pt-4 mt-4 text-xs text-gray-500 dark:text-gray-400">
                      Created: {new Date(booking.created_at).toLocaleString('en-GB')}
                    </div>

                    {canChangeVenue && booking.status === BookingStatus.PENDING && (
                      <div className="border-t pt-4 mt-4">
                        {editingVenueBookingId === booking.id ? (
                          <div className="space-y-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
                            <p className="text-sm font-medium text-gray-800">Change Venue (Admin/Student Council)</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <select
                                value={selectedVenueId}
                                onChange={(event) => setSelectedVenueId(event.target.value === '' ? '' : Number(event.target.value))}
                                className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                                placeholder="Reason for change"
                                className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                                className="px-3 py-2 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-400"
                                disabled={isChangingVenue}
                              >
                                {isChangingVenue ? 'Updating...' : 'Update Venue'}
                              </button>
                            </div>
                          </div>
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

                    {isAdmin && (
                      <div className="border-t pt-4 mt-4 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleDeleteApprovedBooking(booking.id)}
                          className="px-3 py-2 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700"
                        >
                          Delete Permanently
                        </button>
                      </div>
                    )}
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
