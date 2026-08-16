import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import CustomerFeed from "@/models/CustomerFeed";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isAdminRole } from "@/config/user-access";
import { normalizeInteger, normalizeText } from "@/utils/customerFeeds";

function ensurePermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!isAdminRole(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage happy customer feeds." },
      { status: 403 },
    );
  }

  return null;
}

export async function PATCH(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : [];
    const sanitizedIds = orderedIds
      .map((item) => normalizeText(item, { maxLength: 48 }))
      .filter((item) => mongoose.Types.ObjectId.isValid(item));

    if (sanitizedIds.length === 0) {
      return NextResponse.json(
        { success: false, message: "orderedIds is required." },
        { status: 400 },
      );
    }

    // Absolute position of the first id in the list, i.e. the caller's page
    // offset. Without it a drag on page 3 renumbered those rows 1..20 and threw
    // them to the very front of the collection — silent, and invisible until
    // someone noticed the feed had reshuffled. Defaults to 0 so a caller that
    // genuinely sends the whole list keeps the old behaviour.
    const startAt = Math.max(0, normalizeInteger(body?.startAt, 0));

    await connectToDatabase();

    const operations = sanitizedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id },
        update: {
          $set: {
            displayOrder: startAt + index + 1,
            updatedBy: auth.admin.id || null,
          },
        },
      },
    }));

    await CustomerFeed.bulkWrite(operations, { ordered: false });

    return NextResponse.json({
      success: true,
      message: "Feed order updated successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to update feed order." },
      { status: 500 },
    );
  }
}
