import { NextResponse } from "next/server";
import { LAPTOPEX_WHATSAPP_PHONE } from "@/config/laptopex-whatsapp";
export const dynamic = "force-dynamic";
export async function GET() { return NextResponse.json({ success: true, phone: LAPTOPEX_WHATSAPP_PHONE, assignedUserName: "" }); }
