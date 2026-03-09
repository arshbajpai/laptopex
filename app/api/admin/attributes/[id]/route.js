import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Attribute from "@/models/Attribute";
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
            : duplicateField === "source.wpTaxonomy"
              ? "Attribute taxonomy already exists."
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

    const attribute = await Attribute.findById(id);
    if (!attribute) {
      return NextResponse.json(
        { success: false, message: "Attribute not found." },
        { status: 404 },
      );
    }

    if (attribute.isDeleted) {
      return NextResponse.json({
        success: true,
        message: "Attribute is already deleted.",
      });
    }

    attribute.isDeleted = true;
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
