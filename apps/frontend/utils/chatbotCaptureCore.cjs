'use strict';
const clean = value => typeof value === 'string' ? value.trim().slice(0, 1024) : '';
const numeric = value => /^\d+$/.test(clean(value)) ? clean(value) : '';
function tracking(input = {}, pageUrl = '') {
  let params; try { params = new URL(pageUrl).searchParams; } catch { params = new URLSearchParams(); }
  const current = ['utm_source','utm_medium','utm_campaign','gclid','gbraid','wbraid','fbclid','utm_id','gad_campaignid'].some(k => params.has(k));
  const source = current ? {} : input;
  const get = (key, camel) => clean(params.get(key) || source[key] || source[camel]);
  const utm = {
    utm_source: get('utm_source','utmSource'), utm_medium: get('utm_medium','utmMedium'),
    utm_campaign: get('utm_campaign','utmCampaign'), utm_term: get('utm_term','utmTerm'), utm_content: get('utm_content','utmContent'),
    gclid: get('gclid','gclid'), gbraid: get('gbraid','gbraid'), wbraid: get('wbraid','wbraid'), fbclid: get('fbclid','fbclid'),
    utm_campaign_id: get('utm_id','utmId') || get('gad_campaignid','gadCampaignId') || clean(source.campaignId),
    utm_adgroup_id: get('adgroupid','adGroupId'), utm_ad_id: get('creative','adId') || numeric(get('utm_content','utmContent')),
  };
  utm.utm_campaign_id = numeric(utm.utm_campaign_id) || numeric(utm.utm_campaign);
  if (utm.gclid || utm.gbraid || utm.wbraid) { utm.utm_source ||= 'google'; utm.utm_medium ||= 'cpc'; }
  if (utm.utm_source.toLowerCase() === 'google') utm.utm_account_id = '8653181901';
  return utm;
}
function campaign(utm, names = {}) {
  const id = utm.utm_campaign_id;
  const raw = utm.utm_campaign || (utm.utm_source ? `${utm.utm_source}_${utm.utm_medium || 'referral'}` : 'laptopex_direct');
  const key = id || raw;
  return { key: `web_${key.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`, name: names[id] || raw, id };
}
function fields(p, utm) {
  const custom = Object.fromEntries((p.customFields || []).map(f => [f.key, clean(String(f.value ?? ''))]));
  const loc = p.location || {};
  return {
    customer_name: p.name, mobile_number: p.phone, email: p.email || '', message: p.message || '',
    subject: p.subject || '', form_source: p.source || '', form_key: p.formKey || '',
    product_title: p.productTitle || '', product_slug: p.productSlug || '',
    client_type: /corporate|bulk/i.test(p.lookingFor || p.source || '') ? 'Corporate' : 'Individual',
    company_name: custom.company_name || '', quantity: /^\d+$/.test(custom.laptops_required || '') ? Number(custom.laptops_required) : undefined,
    budget_enquiry: custom.budget || '', extra_details: (p.customFields || []).map(f => `${f.label || f.key}: ${f.value}`).join('\n').slice(0,8000),
    city: custom.city || loc.city || '', state: loc.state || '', country: loc.country || '',
    location: [custom.city || loc.city,loc.state,loc.country].filter(Boolean).join(', '),
    location_source: loc.locationSource || 'unknown', pincode: loc.pincode || '',
    page_url: p.page_url || '', visitor_ref: p.rfid || '', whatsapp_consent: p.whatsapp_consent === true, ...utm,
  };
}
module.exports = { tracking, campaign, fields };
