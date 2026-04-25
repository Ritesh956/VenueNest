import axiosInstance from '@/lib/axios';

export interface User {
  id: number;
  username: string;
  name: string;
  email: string;
  registration_id?: string;
  role?: { id: number; name: string } | string;
  is_active: boolean;
  date_joined?: string;
}

export interface Role {
  id: number;
  name: string;
  description?: string;
}

export interface CreateUserPayload {
  username: string;
  name: string;
  email: string;
  password: string;
  role_id: number;
  registration_id?: string;
}

export interface UpdateUserPayload {
  username?: string;
  name?: string;
  email?: string;
  role_id?: number;
  registration_id?: string;
  is_active?: boolean;
}

export interface BulkUploadResult {
  row: number;
  status: 'created' | 'error';
  username?: string;
  errors?: string;
}

export const adminService = {
  getAllUsers: async (): Promise<User[]> => {
    const res = await axiosInstance.get('/auth/user/');
    return res.data.results || res.data;
  },

  createUser: async (data: CreateUserPayload): Promise<User> => {
    const res = await axiosInstance.post('/auth/user/', data);
    return res.data;
  },

  updateUser: async (id: number, data: UpdateUserPayload): Promise<User> => {
    const res = await axiosInstance.put(`/auth/user/${id}/`, data);
    return res.data;
  },

  deleteUser: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/auth/user/${id}/`);
  },

  getAllRoles: async (): Promise<Role[]> => {
    const res = await axiosInstance.get('/auth/role/');
    return res.data.results || res.data;
  },

  bulkUploadUsers: async (file: File): Promise<{ results: BulkUploadResult[] }> => {
    const form = new FormData();
    form.append('file', file);
    const res = await axiosInstance.post('/auth/users/bulk-upload/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getCsvTemplate: () => {
    window.open(`${axiosInstance.defaults.baseURL}/auth/users/csv-template/`, '_blank');
  },
};
