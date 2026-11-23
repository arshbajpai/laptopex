const test = require('node:test'), assert = require('node:assert/strict');
const {category, integration} = require('../utils/leadCaptureRouting.cjs');
const {fields} = require('../utils/chatbotCaptureCore.cjs');
test('website form categories, including legacy shared popup keys', () => {
  for (const source of ['ncr-lp-delhi','noida-seo-page','gurgaon-seo-page','lp-second-hand-laptop-bangalore']) assert.equal(category({source,formKey:'popup-lead-form'}),'all_pages');
  for (const formKey of ['contact-page-form','home-business-quote-form','home-quote-faq-form','city-quote-form']) assert.equal(category({formKey}),'all_pages');
  assert.equal(category({source:'lead-popup',formKey:'popup-lead-form'}),'popup');
  assert.equal(category({source:'corporate-landing',lookingFor:'corporate'}),'corporate');
  assert.equal(category({captureForm:'all_pages',lookingFor:'corporate'}),'all_pages');
  assert.equal(category({captureForm:'popup',source:'custom-popup-source'}),'popup');
  assert.equal(category({source:'unrecognized'}),'unknown');
});
test('admin-only forms never resolve a chatbot integration, even with conflicting markers', () => {
  for (const p of [{formKey:'video-call-form'},{source:'product-video-call'},{leadType:'video_call'},{captureForm:'video_call'},{formKey:'city-partner-lead-form'},{source:'city-partner-lead'},{captureForm:'partner'}]) {
    assert.equal(category({...p,captureForm:p.captureForm || 'all_pages'}),null);
    assert.equal(integration(p,{}),null);
  }
});
test('distinct endpoints, no fallback to a shared hook, exact submitted page preserved', () => {
  const settings={};for (const group of ['popup','all_pages','corporate']) {settings['CHATBOT_'+group.toUpperCase()+'_HOOK_ID']=group;settings['CHATBOT_'+group.toUpperCase()+'_HOOK_SECRET']='test';}
  for (const captureForm of ['popup','all_pages','corporate']) assert.equal(integration({captureForm},settings).hookId,captureForm);
  assert.throws(()=>integration({captureForm:'popup'},{}),/not configured/);
  assert.throws(()=>integration({source:'unknown'},settings),/Unrecognized/);
  const page='https://laptopex.com/contact/?utm_source=google';
  assert.equal(fields({page_url:page},{}).submitted_page_url,page);
});
