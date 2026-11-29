import { NextResponse } from "next/server";
import crypto from "node:crypto";
import connectToDatabase from "@/lib/mongodb";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import { normalizeCrmTrackingContext, recordVisitorEvent } from "@/utils/visitorTrackingServer";
import { enqueueChatbotCapture } from "@/utils/chatbotCaptureServer";
import { LAPTOPEX_WHATSAPP_PHONE } from "@/config/laptopex-whatsapp";
import core from "@/utils/chatbotCaptureCore.cjs";

export const dynamic = "force-dynamic";
async function capture(request, body) {
  const limiter = consumeRateLimit({ key: `whatsapp-click:${getRequestIp(request)}`, limit: 45, windowMs: 60000 });
  if (!limiter.allowed) throw Object.assign(new Error("Please wait and try again."), { status: 429 });
  const ref = /^cb\d{12,40}$/.test(body.ref_id || '') ? body.ref_id : `cb${Date.now()}${crypto.randomInt(100000000,999999999)}`;
  const eventId = /^[a-zA-Z0-9_-]{16,80}$/.test(body.event_id || '') ? body.event_id : crypto.randomUUID();
  const click = { event_type: 'whatsapp_click', event_id: eventId, clicked_at: new Date().toISOString(), destination_phone: LAPTOPEX_WHATSAPP_PHONE };
  const pageUrl = String(body.page_url || '').slice(0,2048);
  const context = normalizeCrmTrackingContext({ ...(body.tracking || {}), rfid: body.rfid, pageUrl, location: body.location || {} }, request);
  const utm = core.tracking(body.tracking, pageUrl);
  const campaign = core.campaign(utm);
  const trackingUtm = { ...utm, utm_campaign: campaign.key.slice(4) };
  await connectToDatabase();
  await enqueueChatbotCapture('whatsapp', eventId, { ...click, ref_id: ref, utm: trackingUtm, original_utm: utm, location: context.location, page_url: pageUrl });
  // Register before redirect. The durable job retries temporary API failures.
  if (process.env.CHATBOT_TRACKER_ID) {
    try {
      await fetch('https://api.vedhasai.com/tracking/collect', { method: 'POST', headers: { 'Content-Type':'application/json', Origin:'https://www.laptopex.com' },
        body: JSON.stringify({ ...click, tracker_id: process.env.CHATBOT_TRACKER_ID, ref_id: ref, utm: trackingUtm,
          location: { city: context.location.city, region: context.location.state, country: context.location.country || 'India', source: context.location.locationSource || 'unknown' }, page_url: pageUrl }),
        signal: AbortSignal.timeout(4000) });
    } catch { /* Durable retry already saved. */ }
  }
  try { await recordVisitorEvent({ request, eventType:'whatsapp_click', payload:{ ...body.tracking, rfid:body.rfid, pageUrl, location:context.location } }); } catch {}
  return { success:true, phone:LAPTOPEX_WHATSAPP_PHONE, ref_id:ref, assignedUserName:'' };
}
export async function POST(request) {
  try { return NextResponse.json(await capture(request, await request.json())); }
  catch(error) { return NextResponse.json({ success:false,message:'Unable to prepare WhatsApp. Please retry.' },{status:error.status || 503}); }
}
export async function GET(request) {
  try {
    const q = request.nextUrl.searchParams;
    const result = await capture(request, { event_id:q.get('event_id'), ref_id:q.get('ref_id'), page_url:q.get('page_url'), rfid:q.get('rfid'), tracking:JSON.parse(q.get('tracking') || '{}'), location:JSON.parse(q.get('location') || '{}') });
    const text = String(q.get('text') || 'Hi LaptopEx, please help with my enquiry.').replace(/(?:RefId|RFID):\s*\S+/gi,'').trim().slice(0,1500);
    return NextResponse.redirect(`https://wa.me/${LAPTOPEX_WHATSAPP_PHONE}?text=${encodeURIComponent(text + '\n\nRefId: ' + result.ref_id)}`,302);
  } catch { return new NextResponse('Unable to prepare your WhatsApp chat. Please go back and try again.',{status:503}); }
}
