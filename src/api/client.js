import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import { disconnectSocket } from '../utils/socket';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

apiClient.interceptors.response.use((response) => {
  return response.data;
}, (error) => {
  if (error.response?.status === 401) {
    disconnectSocket();
    useAuthStore.getState().logout();
  }
  return Promise.reject(error.response?.data || error);
});

export default apiClient;
