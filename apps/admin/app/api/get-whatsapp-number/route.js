import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import {
  DEFAULT_WHATSAPP_PHONE,
  getCurrentWhatsAppDistributionConfig,
  normalizePhone,
  resolveFallbackWhatsAppPhone,
} from "@/utils/whatsappDistribution";
import { getRfidOwnership, normalizeRfid } from "@/utils/rfidOwnership";

function normalizeText(value) {
  return String(value || "").trim();
}

function getPreviewAssignment(configDoc, fallbackPhone) {
  const queue = Array.isArray(configDoc?.queue) ? configDoc.queue : [];
  const participants = Array.isArray(configDoc?.participants) ? configDoc.participants : [];
  if (configDoc?.enabled === false || queue.length === 0 || participants.length === 0) {
    return {
      phone: fallbackPhone,
      assignedUserName: "",
    };
  }

  const pointer = Number(configDoc?.pointer) || 0;
  const queueIndex = ((pointer % queue.length) + queue.length) % queue.length;
  const userId = normalizeText(queue[queueIndex]);
  const participant = participants.find((item) => normalizeText(item?.userId) === userId);
  return {
    phone: normalizePhone(participant?.phone) || fallbackPhone,
    assignedUserName: normalizeText(participant?.name),
  };
}

export async function GET(request) {
  try {
    await connectToDatabase();
    const rfid = normalizeRfid(request?.nextUrl?.searchParams?.get("rfid"));
    if (rfid) {
      const ownership = await getRfidOwnership(rfid, { touch: true, source: "whatsapp" });
      if (ownership) {
        return NextResponse.json(
          {
            success: true,
            phone: normalizePhone(ownership.assignedUserPhone) || DEFAULT_WHATSAPP_PHONE,
            assignedUserName: normalizeText(ownership.assignedUserName),
          },
          { status: 200 },
        );
      }
    }

    const configDoc = await getCurrentWhatsAppDistributionConfig();
    const fallbackPhone = await resolveFallbackWhatsAppPhone(configDoc);
    const assignment = getPreviewAssignment(configDoc, fallbackPhone);
    const phone = normalizePhone(assignment?.phone) || DEFAULT_WHATSAPP_PHONE;

    return NextResponse.json(
      {
        success: true,
        phone,
        assignedUserName: normalizeText(assignment?.assignedUserName),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        success: true,
        phone: DEFAULT_WHATSAPP_PHONE,
        assignedUserName: "",
      },
      { status: 200 },
    );
  }
}
