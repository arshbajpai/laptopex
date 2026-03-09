import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import Attribute from "@/models/Attribute";
import AttributeSet from "@/models/AttributeSet";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildProductPayload, isValidObjectId } from "@/utils/productPayload";
import { sanitizeDynamicProductAttributes } from "@/utils/productAttributeSanitizer";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 500;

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

function resolveAllowedAttributeCodes(attributeSetDoc, activeAttributes = []) {
  const selectedIds = Array.isArray(attributeSetDoc?.attributes)
    ? attributeSetDoc.attributes.map((item) => String(item.attributeId || "")).filter(Boolean)
    : [];
  if (selectedIds.length === 0) {
    return [];
  }

  const attributeById = new Map(
    (Array.isArray(activeAttributes) ? activeAttributes : []).map((item) => [
      String(item._id || ""),
      String(item.code || ""),
    ]),
  );

  return selectedIds
    .map((id) => attributeById.get(id) || "")
    .filter(Boolean);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function parseStockStatus(value) {
  if (value === null) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === "in_stock" || normalized === "out_of_stock") {
    return normalized;
  }

  return null;
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildProductPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const payloadCategoryIds = Array.isArray(payloadResult.value.categoryIds)
      ? payloadResult.value.categoryIds
      : payloadResult.value.categoryId
        ? [payloadResult.value.categoryId]
        : [];
    const categoryCount = await Category.countDocuments({
      _id: { $in: payloadCategoryIds },
      isDeleted: false,
    });
    if (categoryCount !== payloadCategoryIds.length) {
      return NextResponse.json(
        { success: false, message: "One or more categories were not found." },
        { status: 404 },
      );
    }

    if (payloadResult.value.attributeSetId) {
      const attributeSetExists = await AttributeSet.exists({
        _id: payloadResult.value.attributeSetId,
        isDeleted: false,
        isActive: true,
      });
      if (!attributeSetExists) {
        return NextResponse.json(
          { success: false, message: "Attribute set not found or inactive." },
          { status: 404 },
        );
      }
    }

    const activeAttributes = await Attribute.find({
      isDeleted: false,
      status: "active",
      isActive: true,
    })
      .select("_id code name attributeType useInFilter useInSchema status isActive isDeleted")
      .lean();

    let allowedAttributeCodes = null;
    if (payloadResult.value.attributeSetId) {
      const attributeSet = await AttributeSet.findOne({
        _id: payloadResult.value.attributeSetId,
        isDeleted: false,
        isActive: true,
      })
        .select("attributes")
        .lean();
      allowedAttributeCodes = resolveAllowedAttributeCodes(attributeSet, activeAttributes);
    }

    const dynamicPayload = sanitizeDynamicProductAttributes(payloadResult.value, activeAttributes, {
      allowedAttributeCodes,
    });
    const finalPayload = {
      ...payloadResult.value,
      ...dynamicPayload,
    };

    const created = await Product.create(finalPayload);
    const product = await Product.findById(created._id).lean();

    return NextResponse.json(
      { success: true, message: "Product created successfully.", product },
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
          ? "Product slug already exists."
          : "Duplicate key conflict. Please retry.";

      return NextResponse.json({ success: false, message }, { status: 409 });
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create product." },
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

    const page = parsePositiveInt(searchParams.get("page"), 1);
    const requestedLimit = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT);
    const limit = Math.min(requestedLimit, MAX_LIMIT);
    const skip = (page - 1) * limit;

    const filter = { isDeleted: false };

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ title: regex }, { slug: regex }, { brand: regex }];
    }

    const categoryId = searchParams.get("categoryId")?.trim();
    if (categoryId) {
      if (!isValidObjectId(categoryId)) {
        return NextResponse.json(
          { success: false, message: "Invalid categoryId." },
          { status: 400 },
        );
      }
      const categoryCondition = {
        $or: [{ categoryId }, { categoryIds: categoryId }],
      };
      if (Array.isArray(filter.$and)) {
        filter.$and.push(categoryCondition);
      } else if (Array.isArray(filter.$or)) {
        const existingOr = filter.$or;
        delete filter.$or;
        filter.$and = [{ $or: existingOr }, categoryCondition];
      } else {
        filter.$or = categoryCondition.$or;
      }
    }

    const brand = searchParams.get("brand")?.trim();
    if (brand) {
      filter.brand = brand;
    }

    const featured = parseBooleanParam(searchParams.get("featured"));
    if (featured === null) {
      return NextResponse.json(
        { success: false, message: "featured must be true or false." },
        { status: 400 },
      );
    }
    if (featured !== undefined) {
      filter.featured = featured;
    }

    const isActive = parseBooleanParam(searchParams.get("isActive"));
    if (isActive === null) {
      return NextResponse.json(
        { success: false, message: "isActive must be true or false." },
        { status: 400 },
      );
    }
    if (isActive !== undefined) {
      filter.isActive = isActive;
    }

    const stockStatus = parseStockStatus(searchParams.get("stockStatus"));
    if (stockStatus === null) {
      return NextResponse.json(
        { success: false, message: "stockStatus must be in_stock or out_of_stock." },
        { status: 400 },
      );
    }
    if (stockStatus !== undefined) {
      filter.stockStatus = stockStatus;
    }

    await connectToDatabase();

    const [products, totalCount] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      products,
      totalCount,
      totalPages,
      currentPage: page,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch products." },
      { status: 500 },
    );
  }
}
