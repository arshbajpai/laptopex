const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../utils/chatbotCaptureCore.cjs');
test('Google IDs and case survive the real account tracking template', () => {
  const utm = core.tracking({},'https://www.laptopex.com/?utm_source=google&utm_medium=cpc&utm_campaign=22781491160&utm_id=22781491160&utm_term=ThinkPad&utm_content=123456&adgroupid=987654&gclid=CaseSensitiveXYZ');
  assert.equal(utm.gclid,'CaseSensitiveXYZ'); assert.equal(utm.utm_term,'ThinkPad');
  assert.equal(utm.utm_campaign_id,'22781491160'); assert.equal(utm.utm_adgroup_id,'987654'); assert.equal(utm.utm_ad_id,'123456');
  assert.equal(core.campaign(utm,{'22781491160':'Bangalore Search'}).name,'Bangalore Search');
  assert.equal(core.campaign(utm).key,'web_22781491160');
});
test('new ad click never borrows an old click identifier', () => {
  const result = core.tracking({gclid:'OLD',utmCampaign:'old'},'https://www.laptopex.com/?utm_campaign=new&wbraid=NewCase');
  assert.equal(result.gclid,''); assert.equal(result.wbraid,'NewCase'); assert.equal(result.utm_campaign,'new');
});
test('organic navigation preserves a complete carried paid touch', () => {
  const result = core.tracking({gclid:'AbC',utmCampaign:'123',utmSource:'google',utmMedium:'cpc'},'https://www.laptopex.com/products');
  assert.equal(result.gclid,'AbC'); assert.equal(result.utm_campaign_id,'123');
});
test('consent is explicit; custom fields and message are retained', () => {
  const result = core.fields({name:'Example',phone:'919000000101',whatsapp_consent:'true',message:'Please call',customFields:[{key:'company_name',value:'Example Co'},{key:'laptops_required',value:'25'}],location:{state:'Karnataka'}},{});
  assert.equal(result.whatsapp_consent,false); assert.equal(result.company_name,'Example Co');assert.equal(result.quantity,25);assert.equal(result.state,'Karnataka');
});
test('browser attribution replaces a new touch and retains it across pages', () => {
  let saved = null;
  const context = {URL,URLSearchParams,Date,window:{location:{href:'https://www.laptopex.com/?utm_source=google&utm_campaign=Old&gclid=OLD',origin:'https://www.laptopex.com'},localStorage:{getItem:()=>saved,setItem:(_,v)=>{saved=v;}}},document:{referrer:''}};
  let source = fs.readFileSync(require.resolve('../utils/visitorTrackingClient.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/export function/g,'function');
  vm.createContext(context);vm.runInContext(source,context);
  vm.runInContext('captureAttributionFromPage()',context);
  context.window.location.href='https://www.laptopex.com/?utm_source=google&utm_campaign=New&gbraid=NewCASE';
  const next=vm.runInContext('captureAttributionFromPage()',context);
  assert.equal(next.gclid,'');assert.equal(next.gbraid,'NewCASE');assert.equal(next.utmCampaign,'New');
  context.window.location.href='https://www.laptopex.com/contact';
  const carried=vm.runInContext('captureAttributionFromPage()',context);
  assert.equal(carried.gbraid,'NewCASE');assert.equal(carried.utmCampaign,'New');
});
