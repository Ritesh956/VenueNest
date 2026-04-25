import axiosInstance from '@/lib/axios';

export interface Venue {
  id: number;
  name: string;
  address: string;
  capacity: number;
  allow_multiple_bookings: boolean;
  max_concurrent_bookings: number | null;
  is_outdoor: boolean;
  image?: string;
  description?: string;
}

export interface CreateVenuePayload {
  name: string;
  address: string;
  capacity: number;
  description?: string;
  is_outdoor?: boolean;
  allow_multiple_bookings?: boolean;
  max_concurrent_bookings?: number | null;
}

export interface BulkUploadResult {
  row: number;
  status: 'created' | 'error';
  name?: string;
  errors?: string;
}

export interface BlockedPeriod {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
}

export interface VenueBlockedPeriod {
  id: number;
  venue: number;
  venue_name: string;
  name: string;
  start_date: string;
  end_date: string;
}

export const venueService = {
  getAllVenues: async (): Promise<Venue[]> => {
    const res = await axiosInstance.get('/venue/');
    return res.data.results || res.data;
  },

  getVenue: async (id: number): Promise<Venue> => {
    const res = await axiosInstance.get(`/venue/${id}/`);
    return res.data;
  },

  createVenue: async (data: CreateVenuePayload): Promise<Venue> => {
    const res = await axiosInstance.post('/venue/', data);
    return res.data;
  },

  updateVenue: async (id: number, data: Partial<CreateVenuePayload>): Promise<Venue> => {
    const res = await axiosInstance.put(`/venue/${id}/`, data);
    return res.data;
  },

  deleteVenue: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/venue/${id}/`);
  },

  bulkUpload: async (file: File): Promise<{ results: BulkUploadResult[] }> => {
    const form = new FormData();
    form.append('file', file);
    const res = await axiosInstance.post('/venue/bulk-upload/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getCsvTemplate: () => {
    window.open(`${axiosInstance.defaults.baseURL}/venue/csv-template/`, '_blank');
  },

  getBlockedPeriods: async (): Promise<BlockedPeriod[]> => {
    const res = await axiosInstance.get('/blocked-periods/');
    return res.data;
  },

  createBlockedPeriod: async (data: Omit<BlockedPeriod, 'id'>): Promise<BlockedPeriod> => {
    const res = await axiosInstance.post('/blocked-periods/', data);
    return res.data;
  },

  deleteBlockedPeriod: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/blocked-periods/${id}/`);
  },

  getVenueBlockedPeriods: async (): Promise<VenueBlockedPeriod[]> => {
    const res = await axiosInstance.get('/venue-blocked-periods/');
    return res.data;
  },

  createVenueBlockedPeriod: async (data: Omit<VenueBlockedPeriod, 'id' | 'venue_name'>): Promise<VenueBlockedPeriod> => {
    const res = await axiosInstance.post('/venue-blocked-periods/', data);
    return res.data;
  },

  deleteVenueBlockedPeriod: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/venue-blocked-periods/${id}/`);
  },
};
