'use strict';
// Internal website form identity; not a Lead Capture field or UTM parameter.
function category(p = {}) {
  const key = p.formKey || '', source = p.source || '';
  if (p.captureForm === 'video_call' || key === 'video-call-form' || source === 'product-video-call' || p.leadType === 'video_call') return null;
  if (p.captureForm === 'partner' || key === 'city-partner-lead-form' || source === 'city-partner-lead') return null;
  if (['popup', 'all_pages', 'corporate'].includes(p.captureForm)) return p.captureForm;
  if (source === 'corporate-landing') return 'corporate';
  // Older inline landing forms reused popup-lead-form. Source takes precedence.
  if (source.startsWith('lp-') || source.endsWith('-lp') || source.startsWith('ncr-') || source.endsWith('-seo-page')) return 'all_pages';
  if (source === 'lead-popup' || key === 'popup-lead-form') return 'popup';
  if (['contact-page', 'home-business-quote', 'home-quote-faq', 'city-quote-form', 'quote-form'].includes(source) ||
      ['contact-page-form', 'home-business-quote-form', 'home-quote-faq-form', 'city-quote-form'].includes(key)) return 'all_pages';
  return 'unknown'; // Preserve admin delivery; require attention rather than guess.
}
function integration(p, settings) {
  const group = category(p);
  if (group === null) return null;
  if (group === 'unknown') throw Error('Unrecognized website form; integration routing required');
  const prefix = 'CHATBOT_' + group.toUpperCase();
  const hookId = settings[prefix + '_HOOK_ID'], secret = settings[prefix + '_HOOK_SECRET'];
  if (!hookId || !secret) throw Error('Lead capture integration not configured: ' + group);
  return { group, hookId, secret };
}
module.exports = { category, integration };
