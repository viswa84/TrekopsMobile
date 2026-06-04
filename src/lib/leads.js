/**
 * Lead-status + 24h-window helpers — mirrors TrailDesk SupportChatPage logic.
 */
import { palette } from '../theme';

export const LEAD_CONFIG = {
  needs_reply: { label: 'Needs Reply', emoji: '🔴', dot: palette.red[500],     text: palette.red[600],     bg: palette.red[50] },
  contacted:   { label: 'Replied',     emoji: '🟢', dot: palette.primary[500], text: palette.primary[600], bg: palette.primary[50] },
  follow_up:   { label: 'Follow-up',   emoji: '🟡', dot: palette.amber[500],   text: palette.amber[600],   bg: palette.amber[50] },
  done:        { label: 'Done',        emoji: '⚪', dot: palette.slate[400],   text: palette.slate[500],   bg: palette.slate[100] },
};

export const LEAD_TABS = [
  { key: 'all',         label: 'All' },
  { key: 'needs_reply', label: 'Needs Reply' },
  { key: 'window',      label: '24h Window' },
  { key: 'contacted',   label: 'Replied' },
  { key: 'follow_up',   label: 'Follow-up' },
  { key: 'done',        label: 'Done' },
];

export const LEAD_STATUSES = ['needs_reply', 'contacted', 'follow_up', 'done'];

const WINDOW_MS = 24 * 60 * 60 * 1000;

export function leadStatusOf(contact) {
  return contact?.leadStatus || (contact?.source === 'chat' ? 'needs_reply' : null);
}

export function inboundMs(contact) {
  if (!contact?.lastInboundAt) return 0;
  const v = contact.lastInboundAt;
  const t = new Date(Number(v) || v).getTime();
  return isNaN(t) ? 0 : t;
}

export function windowMsRemaining(contact, now = Date.now()) {
  const inb = inboundMs(contact);
  if (!inb) return 0;
  return Math.max(0, inb + WINDOW_MS - now);
}

export function windowIsOpen(contact, now = Date.now()) {
  return windowMsRemaining(contact, now) > 0;
}

export function fmtWindowLeft(ms) {
  if (ms <= 0) return 'closed';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h >= 1) return `${h}h ${m}m left`;
  return `${m}m left`;
}
