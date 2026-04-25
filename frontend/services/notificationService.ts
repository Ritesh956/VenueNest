import axiosInstance from '@/lib/axios';

export interface Notification {
  id: number;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export const notificationService = {
  // Fetch all notifications for current user
  getNotifications: async (): Promise<Notification[]> => {
    try {
      const res = await axiosInstance.get('/notifications/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
      throw error;
    }
  },

  // Mark notification as read
  markAsRead: async (id: number): Promise<Notification> => {
    try {
      const res = await axiosInstance.post(`/notifications/${id}/read/`);
      return res.data;
    } catch (error) {
      console.error(`Failed to mark notification ${id} as read:`, error);
      throw error;
    }
  },

  // Clear all notifications
  clearAllNotifications: async (): Promise<void> => {
    try {
      await axiosInstance.delete('/notifications/clear-all/');
    } catch (error) {
      console.error('Failed to clear all notifications:', error);
      throw error;
    }
  },
};
