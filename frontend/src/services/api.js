import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 120000,
});

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
};

export const documentsApi = {
  list: () => api.get('/documents').then((r) => r.data),
  get: (id) => api.get(`/documents/${id}`).then((r) => r.data),
  status: (id) => api.get(`/documents/${id}/status`).then((r) => r.data),
  upload: (formData, onUploadProgress) =>
    api
      .post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress,
      })
      .then((r) => r.data),
  retry: (id) => api.post(`/documents/${id}/retry`).then((r) => r.data),
  remove: (id) => api.delete(`/documents/${id}`).then((r) => r.data),
  previewUrl: (id) => `${API_BASE_URL}/documents/${id}/preview`,
  downloadUrl: (id) => `${API_BASE_URL}/documents/${id}/download`,
};

export const chatApi = {
  sendMessage: (payload) => api.post('/chat', payload).then((r) => r.data),
  listConversations: () => api.get('/conversations').then((r) => r.data),
  createConversation: (payload = {}) =>
    api.post('/conversations', payload).then((r) => r.data),
  getMessages: (conversationId) =>
    api.get(`/conversations/${conversationId}/messages`).then((r) => r.data),
  deleteConversation: (conversationId) =>
    api.delete(`/conversations/${conversationId}`).then((r) => r.data),
};

export const assetsApi = {
  imageUrl: (assetId) => `${API_BASE_URL}/assets/${assetId}`,
};

export const healthApi = {
  check: () => api.get('/health').then((r) => r.data),
};

export default api;
