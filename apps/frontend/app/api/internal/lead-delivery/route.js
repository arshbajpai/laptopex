import {NextResponse} from 'next/server';
import crypto from 'node:crypto';
import connectToDatabase from '@/lib/mongodb';
import {deliverAdminLead} from '@/utils/adminLeadDelivery';
import {enqueueChatbotCapture} from '@/utils/chatbotCaptureServer';
import spool from '@/utils/leadDeliverySpool.cjs';
export const dynamic='force-dynamic';
export async function POST(request){
 const expected=process.env.LEAD_DELIVERY_SECRET||'',actual=request.headers.get('authorization')||'';
 const want='Bearer '+expected;
 if(!expected||Buffer.byteLength(actual)!==Buffer.byteLength(want)||!crypto.timingSafeEqual(Buffer.from(actual),Buffer.from(want)))return NextResponse.json({error:'Unauthorized'},{status:401});
 const destination=new URL(request.url).searchParams.get('destination');
 if(!['admin','chatbot'].includes(destination))return NextResponse.json({error:'Invalid destination'},{status:400});
 try {const result=await spool.drain(destination,async job=>{await connectToDatabase();if(destination==='admin')await deliverAdminLead(job);else await enqueueChatbotCapture('form',job.id,job.payload)});return NextResponse.json(result)}
 catch{return NextResponse.json({error:'Delivery unavailable'},{status:503})}
}
