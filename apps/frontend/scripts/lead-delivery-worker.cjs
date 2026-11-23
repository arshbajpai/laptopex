'use strict';
const fs=require('fs'),path=require('path');
const app=path.resolve(__dirname,'..');
const dotenv=require('dotenv');const env=dotenv.parse(fs.readFileSync(path.join(app,'.env.local')));
const destination=process.argv[2];if(!['admin','chatbot'].includes(destination)||!env.LEAD_DELIVERY_SECRET)throw Error('Delivery worker configuration missing');
(async()=>{while(true){try{const res=await fetch('http://127.0.0.1:3006/api/internal/lead-delivery?destination='+destination,{method:'POST',headers:{Authorization:'Bearer '+env.LEAD_DELIVERY_SECRET},signal:AbortSignal.timeout(300000)});const data=await res.json();if(!res.ok||data.failed||data.processed)console.log(JSON.stringify({destination,status:res.status,...data}))}catch{console.warn(destination+' delivery retry pending')}await new Promise(r=>setTimeout(r,5000))}})();
