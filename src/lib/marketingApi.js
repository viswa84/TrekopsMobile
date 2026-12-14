/**
 * Marketing REST helpers
 *   POST /api/marketing/preview      → estimate cost + recipient list from filters
 *   POST /api/marketing/bulk-send    → send a template to a recipient list
 *   GET  /api/marketing/campaigns    → past campaign history
 *   POST /api/marketing/campaigns/:id/cancel
 *   GET/POST /api/marketing/settings
 */
import { config } from './config';
import { getCachedToken, storage } from './storage';

async function authJSON() {
  const token = getCachedToken() || (await storage.getToken());
  return { 'Content-Type': 'application/json', Authorization: token ? `Bearer ${token}` : '' };
}

async function api(path, opts = {}) {
  const res = await fetch(`${config.apiBaseUrl}${path}`, {
    ...opts,
    headers: { ...(await authJSON()), ...(opts.headers || {}) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
  return json;
}

export const marketing = {
  preview: (filters) => api('/api/marketing/preview', { method: 'POST', body: JSON.stringify({ filters }) }),
  bulkSend: (body) => api('/api/marketing/bulk-send', { method: 'POST', body: JSON.stringify(body) }),
  listCampaigns: (page = 1, limit = 20) => api(`/api/marketing/campaigns?page=${page}&limit=${limit}`),
  cancelCampaign: (id) => api(`/api/marketing/campaigns/${id}/cancel`, { method: 'POST' }),
  getSettings: () => api('/api/marketing/settings'),
};

export const ads = {
  sync: () => api('/api/ads/sync', { method: 'POST' }),
  overview: () => api('/api/ads/overview'),
  status: () => api('/api/ads/status'),
};

export const aiLogs = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api(`/api/ai-logs${qs ? `?${qs}` : ''}`);
  },
  get: (id) => api(`/api/ai-logs/${id}`),
  rate: (id, rating) => api(`/api/ai-logs/${id}/rate`, { method: 'POST', body: JSON.stringify({ rating }) }),
};
