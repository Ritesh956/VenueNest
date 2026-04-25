import axiosInstance from '@/lib/axios';

export enum BookingEventType {
  PRACTICE = 0,
  GBM = 1,
  EVENT = 2,
  PUBLICITY = 3,
}

export const EVENT_TYPE_LABELS = {
  [BookingEventType.PRACTICE]: 'Practice',
  [BookingEventType.GBM]: 'GBM',
  [BookingEventType.EVENT]: 'Event',
  [BookingEventType.PUBLICITY]: 'Publicity',
};

export enum BookingStatus {
  PENDING = 0,
  APPROVED = 1,
  REJECTED = 2,
  CANCELLED = 3,
}

export const BOOKING_STATUS_LABELS = {
  [BookingStatus.PENDING]: 'Pending',
  [BookingStatus.APPROVED]: 'Approved',
  [BookingStatus.REJECTED]: 'Rejected',
  [BookingStatus.CANCELLED]: 'Cancelled',
};

export interface BookingApproval {
  id: number;
  stage: number;
  status: number;
  status_display: string;
  approver_username: string;
  comments: string;
  approval_date: string;
}

export interface EquipmentRevisionRequest {
  id: number;
  booking: number;
  requested_by: number;
  requested_by_username: string;
  reason: string;
  created_at: string;
}

export interface VenueBooking {
  id: number;
  venue: number;
  requester_username: string;
  venue_name: string;
  club_name?: string;
  proposal_name?: string;
  event_type: BookingEventType;
  event_type_display: string;
  purpose: string;
  description: string;
  status: BookingStatus;
  status_display: string;
  date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  attendees: number;
  approval_stage: number;
  approvals: BookingApproval[];
  equipment_revisions: EquipmentRevisionRequest[];
  workflow: string[];
  // Equipment requirements
  banners_required: number;
  posters_required: number;
  display_boards_required: number;
  information_desk_required: number;
  audio_visual_required: number;
  other_equipment: string;
  created_at: string;
  updated_at: string;
}

export interface CreateBookingPayload {
  venue: number;
  event_type: BookingEventType;
  purpose: string;
  description?: string;
  date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  attendees?: number;
  club?: number | null;
  proposal?: number | null;
  // Equipment requirements (all optional, default 0)
  banners_required?: number;
  posters_required?: number;
  display_boards_required?: number;
  information_desk_required?: number;
  audio_visual_required?: number;
  other_equipment?: string;
}

export interface UpdateBookingPayload {
  banners_required?: number;
  posters_required?: number;
  display_boards_required?: number;
  information_desk_required?: number;
  audio_visual_required?: number;
  other_equipment?: string;
}

export interface ChangeBookingVenuePayload {
  venue: number;
  reason: string;
}

export interface ScheduleResponse {
  mode: 'day' | 'week';
  start_date: string;
  end_date: string;
  count: number;
  bookings: VenueBooking[];
}

export interface AnalyticsData {
  date_range: { start: string; end: string };
  total_bookings: number;
  by_status: Array<{ status: string; status_code: number; count: number }>;
  by_month: Array<{
    year: number;
    month: number;
    month_label: string;
    total: number;
    approved: number;
    rejected: number;
    pending: number;
  }>;
  by_venue: Array<{
    venue_name: string;
    total: number;
    approved: number;
    rejected: number;
    pending: number;
  }>;
  by_requester_type: Array<{ requester_type: string; label: string; count: number }>;
  by_event_type: Array<{ event_type: number; label: string; count: number }>;
  top_clubs: Array<{ club_name: string; total: number; approved: number; rejected: number }>;
  attendee_stats: { total: number; avg: number; max: number };
  equipment_totals: {
    banners: number;
    posters: number;
    display_boards: number;
    information_desk: number;
    audio_visual: number;
  };
  approval_turnaround: { avg_days: number; min_days: number; max_days: number };
  equipment_revision_count: number;
}

export const bookingService = {
  // Create a new booking
  createBooking: async (data: CreateBookingPayload): Promise<VenueBooking> => {
    try {
      const res = await axiosInstance.post('/booking/create/', data);
      return res.data;
    } catch (error) {
      console.error('Failed to create booking:', error);
      console.error('Error response:', (error as { response?: { data?: unknown } }).response?.data);
      throw error;
    }
  },

  // Get user's bookings
  getMyBookings: async (): Promise<VenueBooking[]> => {
    try {
      const res = await axiosInstance.get('/booking/my/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch my bookings:', error);
      throw error;
    }
  },

  // Get all bookings (admin/approvers)
  getAllBookings: async (): Promise<VenueBooking[]> => {
    try {
      const res = await axiosInstance.get('/booking/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch bookings:', error);
      throw error;
    }
  },

  // Get single booking
  getBooking: async (id: number): Promise<VenueBooking> => {
    try {
      const res = await axiosInstance.get(`/booking/${id}/`);
      return res.data;
    } catch (error) {
      console.error(`Failed to fetch booking ${id}:`, error);
      throw error;
    }
  },

  // Update a booking (owner only, while pending)
  updateBooking: async (id: number, data: UpdateBookingPayload): Promise<VenueBooking> => {
    try {
      const res = await axiosInstance.put(`/booking/update/${id}/`, data);
      return res.data;
    } catch (error) {
      console.error(`Failed to update booking ${id}:`, error);
      throw error;
    }
  },

  // Cancel a booking
  cancelBooking: async (id: number): Promise<void> => {
    try {
      await axiosInstance.delete(`/booking/cancel/${id}/`);
    } catch (error) {
      console.error(`Failed to cancel booking ${id}:`, error);
      throw error;
    }
  },

  // Admin: hard delete an approved booking
  deleteApprovedBooking: async (id: number): Promise<void> => {
    try {
      await axiosInstance.delete(`/booking/delete-approved/${id}/`);
    } catch (error) {
      console.error(`Failed to permanently delete booking ${id}:`, error);
      throw error;
    }
  },

  // Get pending bookings for approval
  getPendingBookings: async (): Promise<VenueBooking[]> => {
    try {
      const res = await axiosInstance.get('/booking-approval/pending/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch pending bookings:', error);
      throw error;
    }
  },

  // Get bookings approved by current user (irrespective of final booking status)
  getApprovedByMeBookings: async (): Promise<VenueBooking[]> => {
    try {
      const res = await axiosInstance.get('/booking-approval/approved-by-me/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch approved-by-me bookings:', error);
      throw error;
    }
  },

  // Approve a booking at current stage
  approveBooking: async (id: number, comments?: string): Promise<VenueBooking> => {
    try {
      const payload = comments ? { comments } : {};
      const res = await axiosInstance.post(`/booking-approval/approve/${id}/`, payload);
      return res.data;
    } catch (error) {
      console.error(`Failed to approve booking ${id}:`, error);
      throw error;
    }
  },

  // Reject a booking
  rejectBooking: async (id: number, comments?: string): Promise<VenueBooking> => {
    try {
      const payload = comments ? { comments } : {};
      const res = await axiosInstance.post(`/booking-approval/reject/${id}/`, payload);
      return res.data;
    } catch (error) {
      console.error(`Failed to reject booking ${id}:`, error);
      throw error;
    }
  },

  changeBookingVenue: async (id: number, data: ChangeBookingVenuePayload): Promise<VenueBooking> => {
    try {
      const res = await axiosInstance.post(`/booking/change-venue/${id}/`, data);
      return res.data;
    } catch (error) {
      console.error(`Failed to change booking venue ${id}:`, error);
      throw error;
    }
  },

  // SecurityHead requests the requester to revise equipment requirements
  requestEquipmentRevision: async (id: number, reason: string): Promise<EquipmentRevisionRequest> => {
    try {
      const res = await axiosInstance.post(`/booking-approval/request-equipment-revision/${id}/`, { reason });
      return res.data;
    } catch (error) {
      console.error(`Failed to request equipment revision for booking ${id}:`, error);
      throw error;
    }
  },

  getSchedule: async (params: { date?: string; mode?: 'day' | 'week' }): Promise<ScheduleResponse> => {
    try {
      const query = new URLSearchParams();
      if (params.date) query.set('date', params.date);
      if (params.mode) query.set('mode', params.mode);
      const res = await axiosInstance.get(`/booking/schedule/?${query.toString()}`);
      return res.data;
    } catch (error) {
      console.error('Failed to fetch booking schedule:', error);
      throw error;
    }
  },

  getAnalytics: async (params?: { start_date?: string; end_date?: string }): Promise<AnalyticsData> => {
    try {
      const query = new URLSearchParams();
      if (params?.start_date) query.set('start_date', params.start_date);
      if (params?.end_date) query.set('end_date', params.end_date);
      const qs = query.toString();
      const res = await axiosInstance.get(`/analytics/${qs ? `?${qs}` : ''}`);
      return res.data;
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
      throw error;
    }
  },
};
