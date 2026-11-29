'use strict';
// Laptopex-owned adapter. Reuses the installed chatbot services without changing
// chatbot source. The website database outbox is the durable delivery boundary.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const app = path.resolve(__dirname, '..');
const core = require('../utils/chatbotCaptureCore.cjs');
const formRouting = require('../utils/leadCaptureRouting.cjs');

async function start({ once = false } = {}) {
  const root = process.env.CHATBOT_BACKEND_ROOT || '/var/www/vedhasai/backend';
  const req = createRequire(root + '/package.json');
  const dotenv = req('dotenv');
  const websiteEnv = dotenv.parse(fs.readFileSync(path.join(app, '.env.local')));
  const settings = dotenv.parse(fs.readFileSync(path.join(app, '.env.chatbot-bridge')));
  dotenv.config({ path: root + '/.env', quiet: true });
  if (settings.CHATBOT_BUSINESS_ID !== 'BIZ490421') throw Error('Unexpected target workspace');
  const mongoose = req('mongoose');
  await mongoose.connect(process.env.SAAS_MONGO_URI);
  const { MongoClient, ObjectId } = req('mongodb');
  const website = await MongoClient.connect(websiteEnv.MONGODB_URI);
  const jobs = website.db(websiteEnv.MONGODB_DB || 'laptopex').collection('chatbot_capture_jobs');
  await jobs.createIndex({ status: 1, next_attempt_at: 1 });
  const Business = require(root + '/src/models/Business.model');
  const Setting = require(root + '/src/models/ConversationSetting.model');
  const webhooks = require(root + '/src/services/webhooks.service');
  const routing = require(root + '/src/services/locationRouting/service');
  const tracking = require(root + '/src/services/tracking.service');
  const { buildCampaignNameWritePatch } = require(root + '/src/utils/campaignFields');
  const { normalizeLeadInput } = require(root + '/src/services/leadCapture.service');
  let campaignNames = {}, lastNamesAt = 0, lastNamesAppliedAt = 0;
  async function refreshCampaignNames() {
    if (Date.now() - lastNamesAt < 3600000) return;
    lastNamesAt = Date.now();
    try {
      const env = dotenv.parse(fs.readFileSync(path.resolve(app, '../admin/.env.local')));
      const token = await (await fetch('https://oauth2.googleapis.com/token', { method:'POST', body:new URLSearchParams({ client_id:env.GOOGLE_ADS_CLIENT_ID,client_secret:env.GOOGLE_ADS_CLIENT_SECRET,refresh_token:env.GOOGLE_ADS_REFRESH_TOKEN,grant_type:'refresh_token' }),signal:AbortSignal.timeout(10000) })).json();
      if (!token.access_token) throw Error('Token refresh failed');
      const response = await fetch('https://googleads.googleapis.com/v25/customers/8653181901/googleAds:searchStream', { method:'POST', headers:{Authorization:'Bearer '+token.access_token,'developer-token':env.GOOGLE_ADS_DEVELOPER_TOKEN,'login-customer-id':env.GOOGLE_ADS_MANAGER_CUSTOMER_ID.replace(/-/g,''),'Content-Type':'application/json'},body:JSON.stringify({query:"SELECT campaign.id, campaign.name FROM campaign WHERE campaign.status != 'REMOVED'"}),signal:AbortSignal.timeout(10000) });
      if (!response.ok) throw Error('Campaign lookup failed');
      campaignNames = Object.fromEntries((await response.json()).flatMap(page => (page.results || []).map(r => [r.campaign.id,r.campaign.name])));
    } catch { console.warn('Campaign names unavailable; IDs remain preserved. Will retry.'); lastNamesAt = Date.now() - 3300000; }
  }
  async function processJob(job) {
    const destination = job.kind === 'form' ? formRouting.integration(job.payload, settings) : null;
    if (job.kind === 'form' && !destination) return { skipped: true, reason: 'admin_only_form' };
    const business = await Business.findById(settings.CHATBOT_BUSINESS_ID).lean();
    if (!business || business.status === 'inactive') throw Error('Workspace is inactive');
    const tenant = await require(root + '/src/config/businessDbManager').getBusinessDb(business.database_connection.mongo_uri,{businessId:business._id,databaseName:business.database_connection.database_name});
    const db = tenant.db, p = job.payload;
    if (job.kind === 'whatsapp') {
      await tracking.recordTrackingEvent({eventType:p.event_type,eventId:p.event_id,clickedAt:p.clicked_at,destinationPhone:p.destination_phone,trackerId:settings.CHATBOT_TRACKER_ID,refId:p.ref_id,utm:p.utm,pageUrl:p.page_url,
        location:{city:p.location?.city || '',region:p.location?.state || '',country:p.location?.country || 'India',source:p.location?.locationSource || 'unknown'},headers:{origin:'https://www.laptopex.com'}});
      await db.collection('web_visitor').updateOne({business_id:business._id,ref_id:p.ref_id},{$set:{original_utm:p.original_utm,capture_source:'laptopex.com'}});
      return { ref_id:p.ref_id };
    }
    if (job.kind !== 'form') throw Error('Unknown capture job');
    const utm = core.tracking(p.tracking,p.page_url), campaign = core.campaign(utm,campaignNames), fields = core.fields(p,utm);
    const phone = fields.mobile_number;
    const setting = await Setting.findOne({_id:settings.CHATBOT_SETTING_ID,business_id:business._id,status:'active'}).lean();
    if (!setting) throw Error('Active routing setting unavailable');
    const existing = await db.collection('leads').findOne({business_id:business._id,user_identifier:phone});
    if (existing?.attributes?.client_type && !p.lookingFor && !/corporate|bulk/i.test(p.source || '')) fields.client_type = existing.attributes.client_type;
    // Allocate from location before the mapped webhook creates its lead. The
    // existing routing service reuses this atomic allocation on every retry.
    if (!existing) await routing.initialAssignment({db,businessId:business._id,setting,identifier:phone,
      location:{city:fields.city,state:fields.state,country:fields.country,source:p.location?.locationSource === 'manual' ? 'customer_form' : 'website_estimate'}});
    const payload = { fields, rfid:p.rfid, page_url:p.page_url, location:p.location, source_type:utm.utm_medium === 'cpc' || utm.gclid || utm.gbraid || utm.wbraid ? 'paid' : undefined,
      utm:{...utm,utm_campaign:campaign.key} };
    const result = await webhooks.triggerWebhook({hookId:destination.hookId,secret:destination.secret,idempotencyKey:job._id,payload,requestMeta:{origin:'https://www.laptopex.com',ip:'127.0.0.1'}});
    const leadId = new ObjectId(result.lead_id);
    const normalizedUtm = normalizeLeadInput({phone,utm}).utm;
    const attribution = {utm:normalizedUtm,page_url:p.page_url,website:{rfid:p.rfid,submission_id:job._id},location:{...p.location},captured_at:p.submitted_at};
    const source = {channel:'form_submission',platform:'website',type:payload.source_type || (utm.utm_source ? 'organic':'direct'),entry_point:'website_form'};
    const canonical = await db.collection('campaigns').findOne({campaign_id:campaign.key});
    if (!canonical) throw Error('Captured campaign unavailable');
    const { gclid, gbraid, wbraid, fbclid, ...campaignUtm } = normalizedUtm;
    await db.collection('campaigns').updateOne({_id:canonical._id},{$set:{...buildCampaignNameWritePatch(campaign.name),utm:campaignUtm,source:{platform:'website',type:source.type},google_campaign_id:campaign.id || null,google_account_id:utm.utm_account_id || null,updated_at:new Date()}});
    // Keep original first-touch evidence. Updates carry the latest complete touch.
    await db.collection('leads').updateOne({_id:leadId,business_id:business._id,'primary_attribution.utm':{$exists:false}},{$set:{primary_attribution:attribution,reporting_first_attribution:attribution,reporting_first_source:source,reporting_first_observed_at:new Date(p.submitted_at)}});
    await db.collection('leads').updateOne({_id:leadId,business_id:business._id},{$set:{latest_attribution:attribution,latest_campaign_id:canonical._id,latest_source:source,
      'attributes.ads_potential_value':fields.client_type === 'Corporate'?2000:500,
      'attributes.ads_sales_qualified_value':fields.client_type === 'Corporate'?5000:1000,
      website_ad_consent:p.advertising_consent || {},updated_at:new Date()}});
    // The hook creates its own touchpoint. Enrich only the new submission's
    // touchpoint; never rewrite an older visit's click ID.
    await db.collection('lead_touchpoints').updateMany({business_id:business._id,lead_id:leadId,campaign_id:canonical._id,created_at:{$gte:new Date(p.submitted_at)}},{$set:{utm:normalizedUtm,attribution,source}});
    return {lead_id:result.lead_id,integration_id:destination.hookId,category:destination.group,follow_up:result.follow_up};
  }
  async function drain() {
    await refreshCampaignNames();
    for (let n=0;n<25;n++) {
      const now = new Date(), leaseToken = randomUUID();
      const claimed = await jobs.findOneAndUpdate({$or:[{status:'pending',next_attempt_at:{$lte:now}},{status:'processing',lease_until:{$lt:now}}]},{$set:{status:'processing',lease_token:leaseToken,lease_until:new Date(+now+180000)},$inc:{attempts:1}},{sort:{createdAt:1},returnDocument:'after'});
      const job = claimed?.value === undefined ? claimed : claimed.value;
      if (!job) break;
      try { const result = await processJob(job); await jobs.updateOne({_id:job._id,status:'processing',lease_token:leaseToken},{$set:{status:'completed',result,completed_at:new Date()},$unset:{lease_until:'',lease_token:'',last_error:''}}); console.log(JSON.stringify({job:job._id,status:'completed'})); }
      catch(error) { const permanent = [400,401,403].includes(error.status); const exhausted = job.attempts >= 20;
        await jobs.updateOne({_id:job._id,lease_token:leaseToken},{$set:{status:permanent||exhausted?'needs_attention':'pending',next_attempt_at:new Date(Date.now()+Math.min(3600000,5000*2**Math.min(job.attempts,10))),last_error:String(error.message).slice(0,400)},$unset:{lease_until:'',lease_token:''}});
        console.warn(JSON.stringify({job:job._id,status:'retry_or_attention',error:String(error.message).slice(0,200)})); }
    }
    // Native WhatsApp capture uses the same canonical IDs. Resolve their display
    // names without fabricating campaign identities for unattributed visits.
    if (Date.now() - lastNamesAppliedAt > 60000) {
      const tenant = await require(root + '/src/db/TenantConnectionManager').getTenantDb(settings.CHATBOT_BUSINESS_ID);
      for (const [id,name] of Object.entries(campaignNames)) await tenant.db.collection('campaigns').updateOne({campaign_id:'web_'+id},{$set:{...buildCampaignNameWritePatch(name),google_campaign_id:id,google_account_id:'8653181901'}});
      lastNamesAppliedAt = Date.now();
    }
  }
  do { await drain(); if (!once) await new Promise(resolve=>setTimeout(resolve,2000)); } while(!once);
  await website.close(); await mongoose.disconnect();
}
if (require.main === module) start({once:process.argv.includes('--once')}).then(()=>{if(process.argv.includes('--once'))process.exit(0)}).catch(error=>{console.error('Chatbot capture worker failed: '+error.message);process.exit(1)});
module.exports = { start };
