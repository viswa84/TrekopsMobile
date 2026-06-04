/**
 * uploadFile — upload a local file/image to the backend, return its public URL.
 *
 * Generic endpoint: POST /api/upload (field "file") → { url }
 * Company logo:     POST /api/company/upload-logo    → { url }
 */
import { config } from './config';
import { getCachedToken, storage } from './storage';

export async function uploadFile(asset, { endpoint = '/api/upload', field = 'file', folder } = {}) {
  const token = getCachedToken() || (await storage.getToken());
  const form = new FormData();
  form.append(field, {
    uri: asset.uri,
    name: asset.name || `file_${Date.now()}`,
    type: asset.mimeType || 'application/octet-stream',
  });
  if (folder) form.append('folder', folder);

  const res = await fetch(`${config.apiBaseUrl}${endpoint}`, {
    method: 'POST',
    headers: { Authorization: token ? `Bearer ${token}` : '' },
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.url) throw new Error(json?.error || `Upload failed (${res.status})`);
  return json.url;
}
