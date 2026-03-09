import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import WhatsAppDistributionConfig from "@/models/WhatsAppDistributionConfig";
import {
  DEFAULT_WHATSAPP_PHONE,
  normalizePhone,
  resolveFallbackWhatsAppPhone,
} from "@/utils/whatsappDistribution";

function normalizeText(value) {
  return String(value || "").trim();
}

function getPreviewAssignedPhone(configDoc, fallbackPhone) {
  const queue = Array.isArray(configDoc?.queue) ? configDoc.queue : [];
  const participants = Array.isArray(configDoc?.participants) ? configDoc.participants : [];
  if (configDoc?.enabled === false || queue.length === 0 || participants.length === 0) {
    return fallbackPhone;
  }

  const pointer = Number(configDoc?.pointer) || 0;
  const queueIndex = ((pointer % queue.length) + queue.length) % queue.length;
  const userId = normalizeText(queue[queueIndex]);
  const participant = participants.find((item) => normalizeText(item?.userId) === userId);
  return normalizePhone(participant?.phone) || fallbackPhone;
}

export async function GET() {
  try {
    await connectToDatabase();
    const configDoc = await WhatsAppDistributionConfig.findOne({}).sort({ updatedAt: -1 }).lean();
    const fallbackPhone = await resolveFallbackWhatsAppPhone(configDoc);
    const phone = getPreviewAssignedPhone(configDoc, fallbackPhone) || DEFAULT_WHATSAPP_PHONE;

    return NextResponse.json(
      {
        success: true,
        phone,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        success: true,
        phone: DEFAULT_WHATSAPP_PHONE,
      },
      { status: 200 },
    );
  }
}
