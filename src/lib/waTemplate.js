/**
 * WhatsApp template parser/builder — ported from TrailDesk utils/whatsappTemplate.js.
 * MVP scope: TEXT placeholders (header + body). Media headers & button URL params
 * are surfaced but not yet fillable on mobile.
 */
const PLACEHOLDER_RE = /\{\{\d+\}\}/g;
const count = (t) => (t ? (t.match(PLACEHOLDER_RE) || []).length : 0);

export function parseTemplateSpec(components = []) {
  const spec = { headerParamCount: 0, bodyParamCount: 0, headerMediaFormat: null, bodyText: '', buttonParams: [] };
  components.forEach((c) => {
    const type = (c.type || '').toUpperCase();
    if (type === 'HEADER') {
      const fmt = (c.format || 'TEXT').toUpperCase();
      if (fmt === 'TEXT') spec.headerParamCount = count(c.text);
      else spec.headerMediaFormat = fmt;
    } else if (type === 'BODY') {
      spec.bodyParamCount = count(c.text);
      spec.bodyText = c.text || '';
    } else if (type === 'BUTTONS') {
      (c.buttons || []).forEach((b, idx) => {
        if ((b.type || '').toUpperCase() === 'URL' && count(b.url) > 0) {
          spec.buttonParams.push({ index: idx, type: 'URL', placeholderCount: count(b.url) });
        }
      });
    }
  });
  return spec;
}

export function totalParamCount(spec) {
  return (spec?.headerParamCount || 0) + (spec?.bodyParamCount || 0);
}

/** Build Meta `template.components` from filled text values. */
export function buildTemplateComponents(spec, values = {}) {
  const out = [];
  const header = (values.headerParams || []).filter(v => v != null && v !== '');
  const body = (values.bodyParams || []).filter(v => v != null && v !== '');

  if (spec.headerParamCount > 0 && header.length) {
    out.push({ type: 'header', parameters: header.map(t => ({ type: 'text', text: t })) });
  }
  if (spec.bodyParamCount > 0 && body.length) {
    out.push({ type: 'body', parameters: body.map(t => ({ type: 'text', text: t })) });
  }
  return out;
}
