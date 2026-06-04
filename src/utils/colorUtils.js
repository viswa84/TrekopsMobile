/**
 * colorUtils.js
 * Ported from TrailDesk/src/utils/theme.js — same shadeHex / tintHex logic
 * so mobile and web produce identical palettes from the same company hex.
 */

/** Darkens a hex colour by `amount` percentage points (0-100). */
function shadeHex(hex, amount) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) - Math.round(2.55 * amount)));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) - Math.round(2.55 * amount)));
  const b = Math.max(0, Math.min(255, (n & 0xff) - Math.round(2.55 * amount)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Lightens a hex colour by mixing with white by `factor` (0–1). */
function tintHex(hex, factor) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.round(((n >> 16) & 0xff) + (255 - ((n >> 16) & 0xff)) * factor);
  const g = Math.round(((n >> 8)  & 0xff) + (255 - ((n >> 8)  & 0xff)) * factor);
  const b = Math.round((n & 0xff)          + (255 - (n & 0xff))          * factor);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

/**
 * generatePalette(hex, fallback?)
 * Returns an 8-stop colour palette object {50,100,200,300,400,500,600,700}.
 * Invalid hex → falls back to `fallback`.
 */
export function generatePalette(hex, fallback = '#10b981') {
  const h = HEX6.test(hex ?? '') ? hex : fallback;
  return {
    50:  tintHex(h, 0.88),
    100: tintHex(h, 0.75),
    200: tintHex(h, 0.55),
    300: tintHex(h, 0.35),
    400: tintHex(h, 0.15),
    500: h,
    600: shadeHex(h, 8),
    700: shadeHex(h, 18),
  };
}
