import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Attribute from "@/models/Attribute";
import AttributeSet from "@/models/AttributeSet";
import Product from "@/models/Product";
import mongoose from "mongoose";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildAttributePayload, isValidObjectId } from "@/utils/attributePayload";

function getAttributeId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getAttributeId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid attribute id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const attribute = await Attribute.findById(id).lean();
    if (!attribute) {
      return NextResponse.json(
        { success: false, message: "Attribute not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, attribute });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch attribute." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getAttributeId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid attribute id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildAttributePayload(body, { partial: true });

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    if (Object.keys(payloadResult.value).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields provided for update." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const attribute = await Attribute.findById(id);
    if (!attribute) {
      return NextResponse.json(
        { success: false, message: "Attribute not found." },
        { status: 404 },
      );
    }

    // Cleanup legacy WP taxonomy field before save to avoid stale unique index conflicts.
    await Attribute.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $unset: { "source.wpTaxonomy": "" } },
    );

    Object.assign(attribute, payloadResult.value);
    await attribute.save();

    return NextResponse.json({
      success: true,
      message: "Attribute updated successfully.",
      attribute: attribute.toObject(),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      const duplicateField = Object.keys(error?.keyPattern || {})[0];
      const message =
        duplicateField === "slug"
          ? "Attribute slug already exists."
          : duplicateField === "code"
            ? "Attribute code already exists."
            : "Duplicate key conflict. Please retry.";
      return NextResponse.json(
        { success: false, message },
        { status: 409 },
      );
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update attribute." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getAttributeId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid attribute id." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const permanent = request.nextUrl.searchParams.get("permanent") === "true";

    const attribute = await Attribute.findById(id);
    if (!attribute) {
      return NextResponse.json(
        { success: false, message: "Attribute not found." },
        { status: 404 },
      );
    }

    if (permanent) {
      const objectId = new mongoose.Types.ObjectId(id);
      await Promise.all([
        Attribute.deleteOne({ _id: id }),
        AttributeSet.updateMany(
          {},
          {
            $pull: {
              attributes: { attributeId: objectId },
            },
          },
        ),
        Product.updateMany(
          {},
          {
            $pull: {
              productAttributes: { attributeId: objectId },
              specificationAttributes: { attributeId: objectId },
              variantAttributes: { attributeId: objectId },
              schemaAttributeIndex: { attributeId: objectId },
            },
          },
        ),
      ]);

      return NextResponse.json({
        success: true,
        message: "Attribute permanently deleted successfully.",
      });
    }

    if (attribute.isDeleted) {
      return NextResponse.json({
        success: true,
        message: "Attribute is already deleted.",
      });
    }

    attribute.isDeleted = true;
    attribute.status = "inactive";
    attribute.isActive = false;
    await attribute.save();

    return NextResponse.json({
      success: true,
      message: "Attribute soft-deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete attribute." },
      { status: 500 },
    );
  }
}
