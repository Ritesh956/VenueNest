import axios, { AxiosInstance } from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

export const axiosInstance: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

// Function to get CSRF token from cookies
export const getCSRFToken = (): string | null => {
  const name = 'csrftoken';
  let cookieValue: string | null = null;
  if (document.cookie && document.cookie !== '') {
    const cookies = document.cookie.split(';');
    for (let i = 0; i < cookies.length; i++) {
      const cookie = cookies[i].trim();
      if (cookie.substring(0, name.length + 1) === name + '=') {
        cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
        break;
      }
    }
  }
  return cookieValue;
};

// Request interceptor to add CSRF token to requests
axiosInstance.interceptors.request.use((config) => {
  const csrfToken = getCSRFToken();
  if (csrfToken && ['post', 'put', 'delete', 'patch'].includes(config.method as string)) {
    config.headers['X-CSRFToken'] = csrfToken;
  }
  return config;
});

// Initialize CSRF token on app load
export const initCSRFToken = async (): Promise<void> => {
  try {
    await axiosInstance.get('/auth/csrf/');
  } catch (error) {
    console.error('Failed to initialize CSRF token:', error);
  }
};

export default axiosInstance;

//test
