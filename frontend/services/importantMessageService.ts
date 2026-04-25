import axiosInstance from '@/lib/axios';

export interface ImportantDashboardMessage {
  id: number;
  title: string;
  message: string;
  priority: number;
  priority_label: string;
  created_at: string;
}

export interface AdminImportantDashboardMessage extends ImportantDashboardMessage {
  is_active: boolean;
  created_by_username?: string;
  updated_at: string;
}

export interface CreateImportantDashboardMessagePayload {
  title: string;
  message: string;
  priority: number;
  is_active?: boolean;
}

export const importantMessageService = {
  getClubMemberMessages: async (): Promise<ImportantDashboardMessage[]> => {
    const res = await axiosInstance.get('/dashboard-important-messages/');
    return res.data.results || res.data;
  },

  getAdminMessages: async (): Promise<AdminImportantDashboardMessage[]> => {
    const res = await axiosInstance.get('/admin/dashboard-important-messages/');
    return res.data.results || res.data;
  },

  createAdminMessage: async (data: CreateImportantDashboardMessagePayload): Promise<AdminImportantDashboardMessage> => {
    const res = await axiosInstance.post('/admin/dashboard-important-messages/', data);
    return res.data;
  },

  deleteAdminMessage: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/admin/dashboard-important-messages/${id}/`);
  },
};
