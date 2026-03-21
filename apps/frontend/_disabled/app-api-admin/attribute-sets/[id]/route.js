import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Attribute from "@/models/Attribute";
import AttributeSet from "@/models/AttributeSet";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildAttributeSetPayload, isValidObjectId } from "@/utils/attributeSetPayload";

function getAttributeSetId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

async function validateAttributesExist(attributeItems) {
  if (!Array.isArray(attributeItems) || attributeItems.length === 0) {
    return { success: true };
  }

  const attributeIds = attributeItems.map((item) => item.attributeId);
  const existingCount = await Attribute.countDocuments({
    _id: { $in: attributeIds },
    isDeleted: false,
    status: "active",
    isActive: true,
  });

  if (existingCount !== attributeIds.length) {
    return {
      success: false,
      error: NextResponse.json(
        { success: false, message: "One or more selected attributes are missing or inactive." },
        { status: 400 },
      ),
    };
  }

  return { success: true };
}

async function hydrateAttributeSet(attributeSet) {
  const item = attributeSet && typeof attributeSet === "object" ? attributeSet : null;
  if (!item) {
    return null;
  }

  const attributeIds = (Array.isArray(item.attributes) ? item.attributes : [])
    .map((entry) => String(entry.attributeId || ""))
    .filter(Boolean);

  if (attributeIds.length === 0) {
    return {
      ...item,
      attributes: [],
      attributesCount: 0,
    };
  }

  const attributes = await Attribute.find({
    _id: { $in: attributeIds },
    isDeleted: false,
    status: "active",
    isActive: true,
  })
    .select("name code attributeType inputType useInFilter sortOrder")
    .lean();

  const attributeById = new Map(attributes.map((entry) => [String(entry._id), entry]));
  const mapped = (Array.isArray(item.attributes) ? item.attributes : [])
    .map((entry) => {
      const attributeId = String(entry.attributeId || "");
      const attribute = attributeById.get(attributeId);
      if (!attribute) {
        return null;
      }
      return {
        attributeId,
        sortOrder: Number(entry.sortOrder) || 0,
        attribute,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    ...item,
    attributes: mapped,
    attributesCount: mapped.length,
  };
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getAttributeSetId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid attribute set id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const attributeSet = await AttributeSet.findById(id).lean();
    if (!attributeSet) {
      return NextResponse.json(
        { success: false, message: "Attribute set not found." },
        { status: 404 },
      );
    }

    const detail = await hydrateAttributeSet(attributeSet);
    return NextResponse.json({ success: true, attributeSet: detail });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch attribute set." },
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
    const id = getAttributeSetId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid attribute set id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildAttributeSetPayload(body, { partial: true });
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

    const attributeSet = await AttributeSet.findById(id);
    if (!attributeSet) {
      return NextResponse.json(
        { success: false, message: "Attribute set not found." },
        { status: 404 },
      );
    }

    const validation = await validateAttributesExist(payloadResult.value.attributes);
    if (!validation.success) {
      return validation.error;
    }

    Object.assign(attributeSet, payloadResult.value);
    await attributeSet.save();

    const detail = await hydrateAttributeSet(attributeSet.toObject());
    return NextResponse.json({
      success: true,
      message: "Attribute set updated successfully.",
      attributeSet: detail,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Attribute set slug conflict. Please retry." },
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
      { success: false, message: "Failed to update attribute set." },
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
    const id = getAttributeSetId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid attribute set id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const permanent = request.nextUrl.searchParams.get("permanent") === "true";
    const attributeSet = await AttributeSet.findById(id);
    if (!attributeSet) {
      return NextResponse.json(
        { success: false, message: "Attribute set not found." },
        { status: 404 },
      );
    }

    if (permanent) {
      await AttributeSet.deleteOne({ _id: id });
      return NextResponse.json({
        success: true,
        message: "Attribute set permanently deleted.",
      });
    }

    if (attributeSet.isDeleted) {
      return NextResponse.json({
        success: true,
        message: "Attribute set is already deleted.",
      });
    }

    attributeSet.isDeleted = true;
    await attributeSet.save();

    return NextResponse.json({
      success: true,
      message: "Attribute set deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete attribute set." },
      { status: 500 },
    );
  }
}
