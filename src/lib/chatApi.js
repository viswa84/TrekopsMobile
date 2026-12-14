/**
 * chatApi — thin REST helpers for the chat endpoints the GraphQL layer doesn't cover.
 *   POST /api/chat/:phone/lead         → set lead status / follow-up / note
 *   POST /api/chat/:phone/bot-action   → trigger a bot flow step
 *   GET  /api/chat/:phone/window       → 24h service-window state
 */
import { config } from './config';
import { getCachedToken, storage } from './storage';

async function authHeaders() {
  const token = getCachedToken() || (await storage.getToken());
  return { 'Content-Type': 'application/json', Authorization: token ? `Bearer ${token}` : '' };
}

export async function setLead(phone, body) {
  const res = await fetch(`${config.apiBaseUrl}/api/chat/${phone}/lead`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
  return json;
}

export async function botAction(phone, body) {
  const res = await fetch(`${config.apiBaseUrl}/api/chat/${phone}/bot-action`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error || `Failed (${res.status})`);
    err.code = json?.code;
    throw err;
  }
  return json;
}

export async function getWindow(phone) {
  const res = await fetch(`${config.apiBaseUrl}/api/chat/${phone}/window`, { headers: await authHeaders() });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
  return json; // { open, lastInboundAt, ... }
}

export async function getTemplates() {
  const res = await fetch(`${config.apiBaseUrl}/api/chat/templates`, { headers: await authHeaders() });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
  return json?.templates || [];
}

export async function sendNew(phone, text) {
  const res = await fetch(`${config.apiBaseUrl}/api/chat/send-new`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify({ phone, text }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error || `Failed (${res.status})`);
    err.code = json?.code;
    throw err;
  }
  return json;
}

export async function sendTemplate(phone, body) {
  // body: { name, language, components }
  const res = await fetch(`${config.apiBaseUrl}/api/chat/${phone}/template`, {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Failed (${res.status})`);
  return json;
}
