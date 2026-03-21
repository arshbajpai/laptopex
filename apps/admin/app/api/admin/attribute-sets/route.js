import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Attribute from "@/models/Attribute";
import AttributeSet from "@/models/AttributeSet";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildAttributeSetPayload } from "@/utils/attributeSetPayload";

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

async function hydrateAttributeSetList(items = []) {
  const sets = Array.isArray(items) ? items : [];
  const allAttributeIds = Array.from(
    new Set(
      sets.flatMap((set) =>
        Array.isArray(set?.attributes)
          ? set.attributes.map((item) => String(item.attributeId || "")).filter(Boolean)
          : [],
      ),
    ),
  );

  if (allAttributeIds.length === 0) {
    return sets.map((set) => ({
      ...set,
      attributesCount: Array.isArray(set?.attributes) ? set.attributes.length : 0,
      attributes: [],
    }));
  }

  const attributes = await Attribute.find({
    _id: { $in: allAttributeIds },
    isDeleted: false,
    status: "active",
    isActive: true,
  })
    .select("name code attributeType inputType useInFilter sortOrder")
    .lean();

  const attributeById = new Map(attributes.map((item) => [String(item._id), item]));

  return sets.map((set) => {
    const mapped = (Array.isArray(set?.attributes) ? set.attributes : [])
      .map((item) => {
        const attributeId = String(item.attributeId || "");
        const attribute = attributeById.get(attributeId);
        if (!attribute) {
          return null;
        }
        return {
          attributeId,
          sortOrder: Number(item.sortOrder) || 0,
          attribute,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      ...set,
      attributes: mapped,
      attributesCount: mapped.length,
    };
  });
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildAttributeSetPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const validation = await validateAttributesExist(payloadResult.value.attributes);
    if (!validation.success) {
      return validation.error;
    }

    const created = await AttributeSet.create(payloadResult.value);
    const attributeSet = await AttributeSet.findById(created._id).lean();
    const [hydrated] = await hydrateAttributeSetList([attributeSet]);

    return NextResponse.json(
      { success: true, message: "Attribute set created successfully.", attributeSet: hydrated },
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
      { success: false, message: "Failed to create attribute set." },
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
    const activeOnly = parseBooleanParam(searchParams.get("activeOnly"));
    if (includeDeleted === null || activeOnly === null) {
      return NextResponse.json(
        { success: false, message: "includeDeleted and activeOnly must be true or false." },
        { status: 400 },
      );
    }

    const filter = {};
    if (!includeDeleted) {
      filter.isDeleted = false;
    }
    if (activeOnly === true) {
      filter.isActive = true;
      filter.isDeleted = false;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { slug: regex }];
    }

    await connectToDatabase();

    const attributeSets = await AttributeSet.find(filter)
      .sort({ createdAt: -1 })
      .select("name slug isActive isDeleted attributes createdAt updatedAt")
      .lean();

    const hydrated = await hydrateAttributeSetList(attributeSets);
    return NextResponse.json({
      success: true,
      attributeSets: hydrated,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch attribute sets." },
      { status: 500 },
    );
  }
}
