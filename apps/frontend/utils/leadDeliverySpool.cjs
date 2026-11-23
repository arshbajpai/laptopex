const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const root = () => process.env.LEAD_DELIVERY_DIR || path.join(process.cwd(), '.lead-deliveries');
async function enqueue(id, payload) {
  if (!/^[A-Za-z0-9_.:-]{8,160}$/.test(id)) throw Object.assign(new Error('Invalid submission ID.'), {status:400});
  const key = crypto.createHash('sha256').update(id).digest('hex');
  const dir = path.join(root(), key); await fs.mkdir(dir, {recursive:true,mode:0o700});
  const file = path.join(dir, 'payload.json');
  // Atomic hard link publishes a complete immutable payload, including on concurrent retries.
  const temp = path.join(dir, crypto.randomUUID()+'.tmp');
  await fs.writeFile(temp, JSON.stringify({id,payload}), {mode:0o600});
  try { await fs.link(temp,file); } catch(e) { if(e.code!=='EEXIST')throw e; } finally { await fs.unlink(temp); }
  const stored = JSON.parse(await fs.readFile(file,'utf8'));
  if(stored.payload.phone!==payload.phone)throw Object.assign(new Error('Submission ID already belongs to another enquiry.'),{status:409});
  return {id,duplicate:false};
}
async function drain(destination, deliver) {
  if(!['admin','chatbot'].includes(destination))throw Error('Invalid destination');
  await fs.mkdir(root(),{recursive:true,mode:0o700});
  let processed=0,failed=0;
  for(const key of await fs.readdir(root())) {
    if(!/^[a-f0-9]{64}$/.test(key))continue;
    const dir=path.join(root(),key),done=path.join(dir,destination+'.done'),lock=path.join(dir,destination+'.lock');
    try{await fs.access(done);continue}catch{}
    try{await fs.mkdir(lock)}catch{
      try {const stat=await fs.stat(lock);if(Date.now()-stat.mtimeMs>600000)await fs.rmdir(lock)}catch{}
      continue;
    }
    try {
      const stateFile=path.join(dir,destination+'.retry');
      let state={attempts:0};try{state=JSON.parse(await fs.readFile(stateFile,'utf8'))}catch{}
      if(state.next>Date.now())continue;
      const job=JSON.parse(await fs.readFile(path.join(dir,'payload.json'),'utf8'));
      try { await deliver(job);await fs.writeFile(done,new Date().toISOString(),{mode:0o600});processed++; }
      catch {state.attempts++;state.next=Date.now()+Math.min(3600000,5000*2**Math.min(state.attempts,9));await fs.writeFile(stateFile,JSON.stringify(state),{mode:0o600});failed++;}
    } finally {await fs.rmdir(lock)}
    if(processed+failed>=10)break;
  }
  return {processed,failed};
}
module.exports={enqueue,drain};
