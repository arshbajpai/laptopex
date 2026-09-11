import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryProcurement from "@/models/InventoryProcurement";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  handleInventoryDatabaseError,
  normalizeProcurementDoc,
  normalizeText,
} from "@/utils/inventoryServer";
import { buildWhatsAppMessage } from "@/utils/inventoryProcurement";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = normalizeText(params?.id);
    if (!id) {
      return NextResponse.json({ success: false, message: "Procurement id is required." }, { status: 400 });
    }

    await connectToDatabase();
    const doc = await InventoryProcurement.findById(id).lean();
    if (!doc) {
      return NextResponse.json({ success: false, message: "Procurement not found." }, { status: 404 });
    }

    const procurement = normalizeProcurementDoc(doc);
    return NextResponse.json({
      success: true,
      procurement,
      whatsappMessage: buildWhatsAppMessage(procurement),
    });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load the procurement.");
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can delete a procurement." },
      { status: 403 },
    );
  }

  try {
    const id = normalizeText(params?.id);
    if (!id) {
      return NextResponse.json({ success: false, message: "Procurement id is required." }, { status: 400 });
    }

    await connectToDatabase();
    const deleted = await InventoryProcurement.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ success: false, message: "Procurement not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Procurement deleted." });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to delete the procurement.");
  }
}
