import axiosInstance from '@/lib/axios';

export interface Proposal {
  id: number;
  name: string;
  description: string;
  requested_date: string;
  duration_in_minutes: number;
  attendees: number;
  status: number;
  status_display: string;
  user_username: string;
  user_club_name?: string;
  attachment?: string | null;
  attachment_url?: string | null;
  rejection_reason?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateProposalPayload {
  name: string;
  description: string;
  requested_date: string;
  duration_in_minutes: number;
  attendees: number;
  attachment?: File | null;
}

export interface ProposalWindowResponse {
  window_start: string;
  window_end: string;
  accepted_proposals: Proposal[];
}

export const proposalService = {
  // Create a new proposal
  createProposal: async (data: CreateProposalPayload): Promise<Proposal> => {
    try {
      const { attachment, ...rest } = data;
      if (attachment) {
        const formData = new FormData();
        formData.append('name', rest.name);
        formData.append('description', rest.description);
        formData.append('requested_date', rest.requested_date);
        formData.append('duration_in_minutes', String(rest.duration_in_minutes));
        formData.append('attendees', String(rest.attendees));
        formData.append('attachment', attachment);

        const res = await axiosInstance.post('/proposals/', formData);
        return res.data;
      }

      const res = await axiosInstance.post('/proposals/', rest);
      return res.data;
    } catch (error) {
      console.error('Failed to create proposal:', error);
      const err = error as { response?: { data?: unknown; status?: number } };
      console.error('Error response:', err.response?.data);
      console.error('Error status:', err.response?.status);
      throw error;
    }
  },

  // Fetch all proposals (user's proposals)
  getMyProposals: async (): Promise<Proposal[]> => {
    try {
      const res = await axiosInstance.get('/proposals/');
      console.log('Proposals API response:', res.data);
      // Handle both paginated and non-paginated responses
      const data = res.data.results || res.data;
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error('Failed to fetch proposals:', error);
      throw error;
    }
  },

  // Fetch pending proposals (for StudentWelfare)
  getPendingProposals: async (): Promise<Proposal[]> => {
    try {
      const res = await axiosInstance.get('/proposals/pending/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch pending proposals:', error);
      throw error;
    }
  },

  // Approve a proposal
  approveProposal: async (id: number, comment?: string): Promise<Proposal> => {
    try {
      const payload = comment && comment.trim() ? { comment: comment.trim() } : {};
      const res = await axiosInstance.post(`/proposals/${id}/approve/`, payload);
      return res.data;
    } catch (error) {
      console.error(`Failed to approve proposal ${id}:`, error);
      throw error;
    }
  },

  // Reject a proposal
  rejectProposal: async (id: number, reason: string): Promise<Proposal> => {
    try {
      const res = await axiosInstance.post(`/proposals/${id}/reject/`, { reason });
      return res.data;
    } catch (error) {
      console.error(`Failed to reject proposal ${id}:`, error);
      throw error;
    }
  },

  // Get all proposals (Admin only)
  getAllProposals: async (): Promise<Proposal[]> => {
    try {
      const res = await axiosInstance.get('/proposals/all/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch all proposals:', error);
      throw error;
    }
  },

  // Get proposals for review (Admin + StudentWelfare)
  getReviewProposals: async (): Promise<Proposal[]> => {
    try {
      const res = await axiosInstance.get('/proposals/review/');
      return res.data.results || res.data;
    } catch (error) {
      console.error('Failed to fetch review proposals:', error);
      throw error;
    }
  },

  // Get single proposal
  getProposal: async (id: number): Promise<Proposal> => {
    try {
      const res = await axiosInstance.get(`/proposals/${id}/`);
      return res.data;
    } catch (error) {
      console.error(`Failed to fetch proposal ${id}:`, error);
      throw error;
    }
  },

  // Get approved proposals in ±7 day window around a proposal
  getAcceptedWindow: async (id: number): Promise<ProposalWindowResponse> => {
    try {
      const res = await axiosInstance.get(`/proposals/${id}/accepted-window/`);
      return res.data;
    } catch (error) {
      console.error(`Failed to fetch accepted window for proposal ${id}:`, error);
      throw error;
    }
  },

  // Admin: hard delete an approved proposal
  deleteApprovedProposal: async (id: number): Promise<void> => {
    try {
      await axiosInstance.delete(`/proposals/${id}/delete-approved/`);
    } catch (error) {
      console.error(`Failed to permanently delete proposal ${id}:`, error);
      throw error;
    }
  },
};
