import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import Attribute from "@/models/Attribute";
import AttributeSet from "@/models/AttributeSet";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isValidObjectId } from "@/utils/attributePayload";

const ACTIONS = new Set(["delete", "restore", "permanent_delete"]);

function normalizeAttributeIds(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: "attributeIds must be a non-empty array." };
  }

  const uniqueIds = [...new Set(value)];
  const normalizedIds = [];

  for (const id of uniqueIds) {
    const attributeId = typeof id === "string" ? id.trim() : "";
    if (!isValidObjectId(attributeId)) {
      return { error: `Invalid attribute id: ${id}.` };
    }
    normalizedIds.push(attributeId);
  }

  return { value: normalizedIds };
}

async function cleanupAttributeReferences(attributeIds) {
  const objectIds = attributeIds.map((id) => new mongoose.Types.ObjectId(id));

  const [attributeSetResult, productResult] = await Promise.all([
    AttributeSet.updateMany(
      {},
      {
        $pull: {
          attributes: {
            attributeId: { $in: objectIds },
          },
        },
      },
    ),
    Product.updateMany(
      {},
      {
        $pull: {
          productAttributes: { attributeId: { $in: objectIds } },
          specificationAttributes: { attributeId: { $in: objectIds } },
          variantAttributes: { attributeId: { $in: objectIds } },
          schemaAttributeIndex: { attributeId: { $in: objectIds } },
        },
      },
    ),
  ]);

  return {
    attributeSetsModified: attributeSetResult?.modifiedCount || 0,
    productsModified: productResult?.modifiedCount || 0,
  };
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const action = typeof body?.action === "string" ? body.action.trim().toLowerCase() : "";
    if (!ACTIONS.has(action)) {
      return NextResponse.json(
        { success: false, message: "action must be one of: delete, restore, permanent_delete." },
        { status: 400 },
      );
    }

    const idsResult = normalizeAttributeIds(body?.attributeIds);
    if (idsResult.error) {
      return NextResponse.json(
        { success: false, message: idsResult.error },
        { status: 400 },
      );
    }

    const attributeIds = idsResult.value;
    await connectToDatabase();

    if (action === "delete") {
      const result = await Attribute.updateMany(
        { _id: { $in: attributeIds }, isDeleted: false },
        { $set: { isDeleted: true, status: "inactive", isActive: false } },
      );
      return NextResponse.json({
        success: true,
        message: "Selected attributes deleted successfully.",
        matchedCount: result?.matchedCount || 0,
        modifiedCount: result?.modifiedCount || 0,
      });
    }

    if (action === "restore") {
      const result = await Attribute.updateMany(
        { _id: { $in: attributeIds } },
        { $set: { isDeleted: false } },
      );
      return NextResponse.json({
        success: true,
        message: "Selected attributes restored successfully.",
        matchedCount: result?.matchedCount || 0,
        modifiedCount: result?.modifiedCount || 0,
      });
    }

    const [deleteResult, cleanupStats] = await Promise.all([
      Attribute.deleteMany({ _id: { $in: attributeIds } }),
      cleanupAttributeReferences(attributeIds),
    ]);

    return NextResponse.json({
      success: true,
      message: "Selected attributes permanently deleted.",
      deletedCount: deleteResult?.deletedCount || 0,
      ...cleanupStats,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to apply bulk attribute action." },
      { status: 500 },
    );
  }
}
