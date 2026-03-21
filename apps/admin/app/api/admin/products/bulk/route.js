import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isValidObjectId } from "@/utils/productPayload";

const ACTION_UPDATE_MAP = {
  activate: { isActive: true },
  deactivate: { isActive: false },
  feature: { featured: true },
  unfeature: { featured: false },
  mark_in_stock: { stockStatus: "in_stock" },
  mark_out_of_stock: { stockStatus: "out_of_stock" },
  delete: { isDeleted: true },
};

function normalizeProductIds(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: "productIds must be a non-empty array." };
  }

  const uniqueIds = [...new Set(value)];
  const normalizedIds = [];

  for (const id of uniqueIds) {
    const productId = typeof id === "string" ? id.trim() : "";
    if (!isValidObjectId(productId)) {
      return { error: `Invalid product id: ${id}.` };
    }
    normalizedIds.push(productId);
  }

  return { value: normalizedIds };
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const action = typeof body?.action === "string" ? body.action.trim().toLowerCase() : "";
    const update = ACTION_UPDATE_MAP[action];

    if (!update) {
      return NextResponse.json(
        {
          success: false,
          message: `action must be one of: ${Object.keys(ACTION_UPDATE_MAP).join(", ")}.`,
        },
        { status: 400 },
      );
    }

    const idsResult = normalizeProductIds(body?.productIds);
    if (idsResult.error) {
      return NextResponse.json(
        { success: false, message: idsResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const query = {
      _id: { $in: idsResult.value },
      isDeleted: action === "delete" ? { $in: [false, true] } : false,
    };

    const result = await Product.updateMany(query, { $set: update });

    return NextResponse.json({
      success: true,
      message: "Bulk action applied successfully.",
      action,
      matchedCount: result.matchedCount || 0,
      modifiedCount: result.modifiedCount || 0,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to apply bulk action." },
      { status: 500 },
    );
  }
}
