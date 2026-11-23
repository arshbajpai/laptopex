'use strict';
// Server migration. Dry-run by default; never submits a lead or sends a message.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const {category} = require('../utils/leadCaptureRouting.cjs');
const app = path.resolve(__dirname, '..'), root = process.env.CHATBOT_BACKEND_ROOT || '/var/www/vedhasai/backend';
const r = createRequire(root + '/package.json'), dotenv = r('dotenv');
dotenv.config({path:root+'/.env',quiet:true});
async function run() {
  await r('mongoose').connect(process.env.SAAS_MONGO_URI);
  const B=r(root+'/src/models/Business.model'), H=r(root+'/src/models/Webhook.model'), api=r(root+'/src/services/webhooks.service');
  const b=await B.findById('BIZ490421').lean();assert.ok(b);
  const tenant=await r(root+'/src/config/businessDbManager').getBusinessDb(b.database_connection.mongo_uri,{businessId:b._id,databaseName:b.database_connection.database_name}), db=tenant.db;
  const envPath=path.join(app,'.env.chatbot-bridge'), envText=fs.readFileSync(envPath,'utf8'), settings=dotenv.parse(envText);
  assert.equal(settings.CHATBOT_BUSINESS_ID,b._id);
  const original=await H.findOne({business_id:b._id,hook_id:settings.CHATBOT_HOOK_ID}).select('+security.secret_hash').lean();assert.ok(original);
  const websiteEnv=dotenv.parse(fs.readFileSync(path.join(app,'.env.local')));
  const client=await r('mongodb').MongoClient.connect(websiteEnv.MONGODB_URI), website=client.db(websiteEnv.MONGODB_DB||'laptopex');
  const jobs=await website.collection('chatbot_capture_jobs').find({kind:'form'}).toArray();
  const counts={};for(const job of jobs){const group=category(job.payload);counts[String(group)]=(counts[String(group)]||0)+1;}
  console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'dry-run',forms:counts,unfinished:jobs.filter(j=>j.status!=='completed').length}));
  if(!process.argv.includes('--apply'))return;
  // Quiesce the capture worker before applying; refuse ambiguous in-flight work.
  assert.ok(jobs.every(j=>j.status==='completed'),'Drain/review unfinished form jobs before migrating');
  const EJSON=r('bson').EJSON, snapshot={business:b,hooks:await H.find({business_id:b._id}).select('+security.secret_hash').lean(),jobs,bridge:envText,collections:{}};
  for(const name of ['leads','conversation_memory','lead_capture_submissions','lead_capture_activities','lead_capture_deliveries']) snapshot.collections[name]=await db.collection(name).find({business_id:b._id}).toArray();
  const backup='/var/backups/vedhasai/laptopex-form-split-'+Date.now()+'.json';
  fs.writeFileSync(backup,EJSON.stringify(snapshot),{mode:0o600,flag:'wx'});
  if(!b.memory_settings.attributes.some(a=>a.key==='submitted_page_url')) await B.updateOne({_id:b._id},{$push:{'memory_settings.attributes':{key:'submitted_page_url',label:'Submitted Page URL',type:'text',default_value:'',share_with_ai_memory_tool:false,shared_in_history:false,show_in_filter:true,use_in_reporting:true}}});
  const fields=original.fields.filter(f=>f.key!=='submitted_page_url');
  fields.push({key:'submitted_page_url',label:'Submitted Page URL',type:'text',target_key:'submitted_page_url',write_mode:'replace',required:false});
  const config={fields,mapping_version:2,source_kind:original.source_kind,duplicate_strategy:original.duplicate_strategy,follow_up:original.follow_up,template_id:original.template?.template_id,template_mappings:original.template?.mappings,ai_config:original.ai_config,allowed_domains:original.security.allowed_domains,allowed_ips:original.security.allowed_ips};
  const names={all_pages:'LaptopEx - All Pages Form',popup:'LaptopEx - Popup Form',corporate:'LaptopEx - Corporate Form'}, hooks={};
  // Retain the old URL for All Pages; each other integration gets a unique secret.
  hooks.all_pages=await api.updateWebhook(b._id,String(original._id),{...config,name:names.all_pages});
  settings.CHATBOT_ALL_PAGES_HOOK_ID=original.hook_id;settings.CHATBOT_ALL_PAGES_HOOK_SECRET=settings.CHATBOT_HOOK_SECRET;
  function saveSettings(){const next=envPath+'.split-next';fs.writeFileSync(next,Object.entries(settings).map(([k,v])=>k+'='+JSON.stringify(v)).join('\n')+'\n',{mode:0o600});fs.renameSync(next,envPath);}
  saveSettings();
  for(const group of ['popup','corporate']) {
    const prefix='CHATBOT_'+group.toUpperCase();
    if(settings[prefix+'_HOOK_ID']) {hooks[group]=await H.findOne({business_id:b._id,hook_id:settings[prefix+'_HOOK_ID']}).lean();assert.ok(hooks[group]);}
    else {assert.equal(await H.countDocuments({business_id:b._id,name:names[group]}),0,'Review existing integration before retrying');const made=await api.createWebhook(b._id,{...config,name:names[group]});hooks[group]=made;settings[prefix+'_HOOK_ID']=made.hook_id;settings[prefix+'_HOOK_SECRET']=made.credential;saveSettings();}
  }
  let migrated=0;
  for(const job of jobs) {
    const group=category(job.payload), hook=hooks[group];if(!hook)continue;
    const filter={business_id:b._id,submission_id:job._id,integration_id:original.hook_id};
    for(const name of ['lead_capture_submissions','lead_capture_activities','lead_capture_deliveries']) {
      const set={integration_id:hook.hook_id};
      if(hook.hook_id!==original.hook_id)set['legacy_integration_id']=original.hook_id;
      if(name==='lead_capture_activities' && job.payload.page_url)set['fields.submitted_page_url']=job.payload.page_url;
      await db.collection(name).updateMany(filter,{$set:set});
    }
    const lead=await db.collection('leads').findOne({business_id:b._id,'latest_capture.submission_id':job._id});
    if(lead){const set={'latest_capture.integration_id':hook.hook_id,'latest_capture.integration_name':names[group]};if(job.payload.page_url)set['attributes.submitted_page_url']=job.payload.page_url;
      await db.collection('leads').updateOne({_id:lead._id},{$set:set});
      if(job.payload.page_url)await db.collection('conversation_memory').updateMany({business_id:b._id,user_identifier:lead.user_identifier},{$set:{'user_history_memory.submitted_page_url':job.payload.page_url}});
    }
    await website.collection('chatbot_capture_jobs').updateOne({_id:job._id},{$set:{'result.integration_id':hook.hook_id,'result.category':group}});migrated++;
  }
  for(const [group,hook] of Object.entries(hooks)) {
    const received=await db.collection('lead_capture_submissions').countDocuments({business_id:b._id,integration_id:hook.hook_id,status:'completed'});
    await H.updateOne({hook_id:hook.hook_id},{$set:{'stats.received':received}});
    const preview=await api.testWebhook({businessId:b._id,hookId:hook.hook_id});assert.notEqual(preview.ok,false,JSON.stringify(preview));
  }
  for(const [name,before] of Object.entries(snapshot.collections))assert.equal(await db.collection(name).countDocuments({business_id:b._id}),before.length,'Record count changed: '+name);
  console.log(JSON.stringify({backup,migrated,integrations:Object.fromEntries(Object.entries(hooks).map(([k,v])=>[k,{name:names[k],hook_id:v.hook_id}])),record_counts_preserved:true,validation:'preview only; no sends'}));
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1)});
