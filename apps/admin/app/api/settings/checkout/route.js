import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toPublicCheckoutSettings } from "@/utils/checkoutSettingsPayload";
import { DEFAULT_CHECKOUT_SETTINGS } from "@/config/checkout-settings-defaults";

export async function GET() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      settings: toPublicCheckoutSettings(settings),
    });
  } catch {
    return NextResponse.json(
      {
        success: true,
        settings: {
          ...DEFAULT_CHECKOUT_SETTINGS,
          phonePe: {
            enabled: DEFAULT_CHECKOUT_SETTINGS.phonePe.enabled,
            environment: DEFAULT_CHECKOUT_SETTINGS.phonePe.environment,
          },
        },
      },
      { status: 200 },
    );
  }
}
