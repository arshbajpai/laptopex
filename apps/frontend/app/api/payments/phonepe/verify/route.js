import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { syncPhonePeOrderStatus } from "@/utils/phonepeOrderSync";

export async function POST(request) {
  try {
    const body = await request.json();
    const merchantTransactionId =
      typeof body?.merchantTransactionId === "string"
        ? body.merchantTransactionId.trim()
        : "";

    if (!merchantTransactionId) {
      return NextResponse.json(
        { success: false, message: "merchantTransactionId is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const settingsDoc = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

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
      totalAmount: Number(syncResult.order?.totalAmount) || 0,
      currency: "INR",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to verify PhonePe payment status." },
      { status: 500 },
    );
  }
}
