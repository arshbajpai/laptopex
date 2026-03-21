import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { seedInventoryDemoData } from "@/utils/inventoryDemoSeed";

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json().catch(() => ({}));
    await connectToDatabase();

    const result = await seedInventoryDemoData({
      actor: auth.admin,
      replaceExisting: Boolean(body?.replaceExisting),
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to seed inventory demo data.");
  }
}
