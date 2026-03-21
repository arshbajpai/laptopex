import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { toServerCheckoutSettings } from "@/utils/checkoutSettingsPayload";
import {
  decodePhonePeCallbackPayload,
  verifyPhonePeCallbackSignature,
} from "@/utils/phonepe";
import { syncPhonePeOrderStatus } from "@/utils/phonepeOrderSync";

export async function POST(request) {
  try {
    const body = await request.json();
    const responseBase64 =
      typeof body?.response === "string" ? body.response.trim() : "";
    if (!responseBase64) {
      return NextResponse.json(
        { success: false, message: "Invalid callback payload." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const checkoutSettings = toServerCheckoutSettings(settingsDoc);
    const phonePe = checkoutSettings.phonePe;

    const xVerifyHeader =
      request.headers.get("x-verify") || request.headers.get("X-VERIFY") || "";

    const signatureValid = verifyPhonePeCallbackSignature({
      responseBase64,
      xVerifyHeader,
      saltKey: phonePe.saltKey,
      saltIndex: phonePe.saltIndex,
    });

    if (!signatureValid) {
      return NextResponse.json(
        { success: false, message: "Invalid callback signature." },
        { status: 401 },
      );
    }

    const decodedPayload = decodePhonePeCallbackPayload(responseBase64);
    const merchantTransactionId =
      typeof decodedPayload?.data?.merchantTransactionId === "string"
        ? decodedPayload.data.merchantTransactionId.trim()
        : "";

    if (!merchantTransactionId) {
      return NextResponse.json(
        { success: false, message: "merchantTransactionId missing in callback." },
        { status: 400 },
      );
    }

    const syncResult = await syncPhonePeOrderStatus({
      merchantTransactionId,
      settingsDoc,
    });

    if (!syncResult.success) {
      return NextResponse.json(
        { success: false, message: syncResult.message },
        { status: syncResult.status || 500 },
      );
    }

    return NextResponse.json({
      success: true,
      paymentStatus: syncResult.paymentStatus,
      orderStatus: syncResult.orderStatus,
      orderNumber: syncResult.order?.orderNumber || "",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to process PhonePe callback." },
      { status: 500 },
    );
  }
}
