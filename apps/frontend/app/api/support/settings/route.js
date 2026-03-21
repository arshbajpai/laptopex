import { NextResponse } from "next/server";
import { getSupportSettings } from "@/utils/supportTicket";

export async function GET() {
  try {
    const settings = await getSupportSettings();

    return NextResponse.json({
      success: true,
      settings: {
        enabled: settings.enabled,
        ticketPrefix: settings.ticketPrefix,
        issueCategories: settings.issueCategories,
        maxAttachmentsPerTicket: settings.maxAttachmentsPerTicket,
        maxAttachmentSizeMb: settings.maxAttachmentSizeMb,
        acceptedAttachmentExtensions: settings.acceptedAttachmentExtensions,
        customerCanReopen: settings.customerCanReopen,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load support settings." },
      { status: 500 },
    );
  }
}
