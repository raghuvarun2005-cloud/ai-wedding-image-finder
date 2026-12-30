import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:8001';

const TOKEN_STORAGE_KEY = 'awm_access_token';
const USER_STORAGE_KEY = 'awm_user';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredAuth(token, user) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'ngrok-skip-browser-warning': 'true',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.response?.data?.detail) {
    if (typeof err.response.data.detail === 'string') {
      return err.response.data.detail;
    }
    if (Array.isArray(err.response.data.detail)) {
      return err.response.data.detail.map((d) => d.msg || String(d)).join(', ');
    }
  }
  return err?.message || fallback;
}

// Auth API
export const authApi = {
  login: (payload) => apiClient.post('/api/auth/login', payload).then((r) => r.data),
  register: (payload) => apiClient.post('/api/auth/register', payload).then((r) => r.data),
  me: () => apiClient.get('/api/auth/me').then((r) => r.data),
};

// Events API
export const eventsApi = {
  list: () => apiClient.get('/api/events').then((r) => r.data),
  get: (eventId) => apiClient.get(`/api/events/${eventId}`).then((r) => r.data),
  create: (payload) => apiClient.post('/api/events', payload).then((r) => r.data),
  update: (eventId, payload) => apiClient.patch(`/api/events/${eventId}`, payload).then((r) => r.data),
  remove: (eventId) => apiClient.delete(`/api/events/${eventId}`).then((r) => r.data),
  listTokens: (eventId) => apiClient.get(`/api/events/${eventId}/tokens`).then((r) => r.data),
  createToken: (eventId, payload) =>
    apiClient.post(`/api/events/${eventId}/tokens`, payload).then((r) => r.data),
  revokeToken: (eventId, tokenId) =>
    apiClient.delete(`/api/events/${eventId}/tokens/${tokenId}`).then((r) => r.data),
};

// Photos API
export const photosApi = {
  list: (eventId, status = 'all') =>
    apiClient.get(`/api/events/${eventId}/photos`, { params: { status } }).then((r) => r.data),
  uploadBatch: (eventId, files, autoProcess = true, onProgress) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    formData.append('auto_process', String(autoProcess));
    return apiClient
      .post(`/api/events/${eventId}/photos/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
        timeout: 30 * 60 * 1000,
      })
      .then((r) => r.data);
  },
  processEvent: (eventId, reprocessAll = false) =>
    apiClient
      .post(`/api/events/${eventId}/photos/process`, null, {
        params: { reprocess_all: reprocessAll },
      })
      .then((r) => r.data),
  processOne: (photoId) => apiClient.post(`/api/photos/${photoId}/process`).then((r) => r.data),
  listFaces: (photoId) => apiClient.get(`/api/photos/${photoId}/faces`).then((r) => r.data),
  remove: (photoId) => apiClient.delete(`/api/photos/${photoId}`).then((r) => r.data),
};

// Guest API
export const guestApi = {
  getEventInfo: (eventToken) => apiClient.get(`/api/guest/${eventToken}`).then((r) => r.data),
  searchBySelfie: (eventToken, selfieBlob, consent, filename = 'selfie.jpg') => {
    const formData = new FormData();
    formData.append('selfie', selfieBlob, filename);
    formData.append('consent', String(consent));
    return apiClient
      .post(`/api/guest/${eventToken}/search`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 5 * 60 * 1000,
      })
      .then((r) => r.data);
  },
  downloadSelectedZip: async (eventToken, photoIds, filename = 'wedding-moments.zip') => {
    const resp = await apiClient.post(
      `/api/guest/${eventToken}/download-zip`,
      { photo_ids: photoIds },
      { responseType: 'blob', timeout: 10 * 60 * 1000 }
    );
    const url = window.URL.createObjectURL(new Blob([resp.data], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};

// Admin API
export const adminApi = {
  overview: () => apiClient.get('/api/admin/overview').then((r) => r.data),
};

// System Health
export const systemApi = {
  health: () => apiClient.get('/api/health').then((r) => r.data),
};
