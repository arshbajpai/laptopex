import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Attribute from "@/models/Attribute";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildAttributePayload } from "@/utils/attributePayload";

function parseBooleanParam(value) {
  if (value === null) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }

  return null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildAttributePayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const created = await Attribute.create(payloadResult.value);
    const attribute = await Attribute.findById(created._id).lean();

    return NextResponse.json(
      { success: true, message: "Attribute created successfully.", attribute },
      { status: 201 },
    );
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
      { success: false, message: "Failed to create attribute." },
      { status: 500 },
    );
  }
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const includeDeleted = parseBooleanParam(searchParams.get("includeDeleted"));

    if (includeDeleted === null) {
      return NextResponse.json(
        { success: false, message: "includeDeleted must be true or false." },
        { status: 400 },
      );
    }

    const filter = {};
    if (!includeDeleted) {
      filter.isDeleted = false;
    }

    const type = searchParams.get("attributeType")?.trim().toLowerCase();
    if (type) {
      filter.attributeType = type;
    }

    const activeOnly = parseBooleanParam(searchParams.get("activeOnly"));
    if (activeOnly === null) {
      return NextResponse.json(
        { success: false, message: "activeOnly must be true or false." },
        { status: 400 },
      );
    }
    if (activeOnly === true) {
      filter.status = "active";
      filter.isActive = true;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { name: regex },
        { slug: regex },
        { code: regex },
        { "source.wpTaxonomy": regex },
      ];
    }

    await connectToDatabase();

    const attributes = await Attribute.find(filter).sort({ sortOrder: 1, createdAt: -1 }).lean();

    return NextResponse.json({ success: true, attributes });
  } catch (error) {
    console.error("GET /api/admin/attributes failed", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch attributes." },
      { status: 500 },
    );
  }
}
