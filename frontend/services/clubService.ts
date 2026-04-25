import axiosInstance from '@/lib/axios';

export interface FacultyAdvisorRef {
  id: number;
  name: string;
  username: string;
}

export interface Club {
  id: number;
  name: string;
  description?: string;
  image?: string;
  faculty_advisors: FacultyAdvisorRef[];
  is_banned: boolean;
  ban_reason?: string;
  banned_at?: string;
  member_count?: number;
  created_at?: string;
}

export interface CreateClubPayload {
  name: string;
  description?: string;
  faculty_advisor_ids?: number[];
}

export interface UpdateMyClubDetailsPayload {
  description?: string;
  image?: File | null;
  remove_image?: boolean;
}

export interface BulkUploadResult {
  row: number;
  status: 'created' | 'error';
  name?: string;
  errors?: string;
}

export const clubService = {
  getAllClubs: async (): Promise<Club[]> => {
    const res = await axiosInstance.get('/clubs/');
    return res.data.results || res.data;
  },

  createClub: async (data: CreateClubPayload): Promise<Club> => {
    const res = await axiosInstance.post('/clubs/', data);
    return res.data;
  },

  updateClub: async (id: number, data: Partial<CreateClubPayload>): Promise<Club> => {
    const res = await axiosInstance.put(`/clubs/${id}/`, data);
    return res.data;
  },

  getMyClub: async (): Promise<Club> => {
    const res = await axiosInstance.get('/clubs/my/');
    return res.data;
  },

  updateMyClubDetails: async (data: UpdateMyClubDetailsPayload): Promise<Club> => {
    const form = new FormData();
    if (data.description !== undefined) {
      form.append('description', data.description);
    }
    if (data.image) {
      form.append('image', data.image);
    }
    if (data.remove_image) {
      form.append('remove_image', 'true');
    }

    const res = await axiosInstance.put('/clubs/my/', form);
    return res.data;
  },

  deleteClub: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/clubs/${id}/`);
  },

  banClub: async (id: number, reason: string): Promise<Club> => {
    const res = await axiosInstance.post(`/clubs/${id}/ban/`, { reason });
    return res.data;
  },

  unbanClub: async (id: number): Promise<Club> => {
    const res = await axiosInstance.post(`/clubs/${id}/unban/`);
    return res.data;
  },

  bulkUpload: async (file: File): Promise<{ results: BulkUploadResult[] }> => {
    const form = new FormData();
    form.append('file', file);
    const res = await axiosInstance.post('/clubs/bulk-upload/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getCsvTemplate: () => {
    window.open(`${axiosInstance.defaults.baseURL}/clubs/csv-template/`, '_blank');
  },
};
