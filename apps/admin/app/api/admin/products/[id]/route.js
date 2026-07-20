import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import Redirect from "@/models/Redirect";
import Attribute from "@/models/Attribute";
import AttributeSet from "@/models/AttributeSet";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildProductPayload, isValidObjectId } from "@/utils/productPayload";
import {
  invalidateRedirectCache,
  validateRedirectInput,
} from "@/utils/seoRedirects";
import { sanitizeDynamicProductAttributes } from "@/utils/productAttributeSanitizer";
import { getProductStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";
import { getProductDetailCacheTag } from "@/utils/cacheTags";

const PRODUCT_LISTING_REVALIDATE_PATHS = ["/", "/store", "/search"];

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

function getProductId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

function normalizeSlugForConflictResolution(value) {
  return String(value || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
}

function uniquePaths(paths = []) {
  return Array.from(new Set((Array.isArray(paths) ? paths : []).filter(Boolean)));
}

function isDuplicateSlugError(error) {
  if (!error || Number(error?.code) !== 11000) {
    return false;
  }
  const keyPattern = error?.keyPattern && typeof error.keyPattern === "object" ? error.keyPattern : {};
  const duplicateField = Object.keys(keyPattern)[0];
  return duplicateField === "slug";
}

async function releaseSlugFromDeletedProducts(slug, excludeId) {
  const normalizedSlug = normalizeSlugForConflictResolution(slug);
  if (!normalizedSlug) {
    return 0;
  }

  const conflictRows = await Product.find({
    slug: normalizedSlug,
    isDeleted: true,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select("_id slug")
    .lean();

  if (!Array.isArray(conflictRows) || conflictRows.length === 0) {
    return 0;
  }

  let releasedCount = 0;
  for (const row of conflictRows) {
    const rowId = String(row?._id || "").trim();
    if (!rowId) {
      continue;
    }

    let candidate = `${normalizedSlug}-deleted-${rowId.slice(-6)}`;
    let safetyCounter = 1;
    while (
      await Product.exists({
        slug: candidate,
        _id: { $ne: rowId },
      })
    ) {
      candidate = `${normalizedSlug}-deleted-${rowId.slice(-6)}-${safetyCounter}`;
      safetyCounter += 1;
    }

    await Product.updateOne(
      { _id: rowId, isDeleted: true },
      {
        $set: {
          slug: candidate,
        },
      },
    );
    releasedCount += 1;
  }

  return releasedCount;
}

async function upsertProductSlugRedirect(previousSlug, nextSlug) {
  const fromSlug = normalizeSlugForConflictResolution(previousSlug);
  const toSlug = normalizeSlugForConflictResolution(nextSlug);
  if (!fromSlug || !toSlug || fromSlug === toSlug) {
    return false;
  }

  const oldUrl = `/product/${fromSlug}`;
  const existingRedirect = await Redirect.findOne({ oldUrl }).select("_id").lean();
  const validation = await validateRedirectInput(
    {
      oldUrl,
      newUrl: `/product/${toSlug}`,
      redirectType: 301,
      status: "active",
    },
    { excludeId: existingRedirect?._id?.toString?.() || "" },
  );

  if (validation.errors.length > 0) {
    return false;
  }

  await Redirect.findOneAndUpdate(
    { oldUrl: validation.value.oldUrl },
    {
      $set: {
        newUrl: validation.value.newUrl,
        redirectType: validation.value.redirectType,
        status: "active",
      },
      $setOnInsert: {
        oldUrl: validation.value.oldUrl,
        hitsCount: 0,
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );

  return true;
}

async function getProductStaticPathSet(product) {
  if (!product?.slug) {
    return [];
  }

  const categoryIds = Array.isArray(product.categoryIds)
    ? product.categoryIds.filter(Boolean)
    : product.categoryId
      ? [product.categoryId]
      : [];

  if (categoryIds.length === 0) {
    return getProductStaticPaths(product, []);
  }

  const categories = await Category.find({
    _id: { $in: categoryIds },
    isDeleted: false,
    isActive: true,
  })
    .select("slug")
    .lean();

  return getProductStaticPaths(product, categories);
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const product = await Product.findById(id).lean();
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, product });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch product." },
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
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildProductPayload(body, { partial: true });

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

    const product = await Product.findById(id);
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = await getProductStaticPathSet(product.toObject());
    const previousSlug = String(product.slug || "").trim();
    if (payloadResult.value.categoryId || Array.isArray(payloadResult.value.categoryIds)) {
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

    const nextPayload = { ...payloadResult.value };

    // Set nested SEO block explicitly to avoid edge-cases where subdocument
    // updates are not persisted reliably via shallow Object.assign.
    if (
      nextPayload.priceSeoDescription &&
      typeof nextPayload.priceSeoDescription === "object"
    ) {
      if (nextPayload.priceSeoDescription.showOnProductPage !== undefined) {
        product.set(
          "priceSeoDescription.showOnProductPage",
          Boolean(nextPayload.priceSeoDescription.showOnProductPage),
        );
      }
      if (nextPayload.priceSeoDescription.content !== undefined) {
        product.set(
          "priceSeoDescription.content",
          String(nextPayload.priceSeoDescription.content || "").trim(),
        );
      }
      delete nextPayload.priceSeoDescription;
    }

    Object.assign(product, nextPayload);

    const activeAttributes = await Attribute.find({
      isDeleted: false,
      status: "active",
      isActive: true,
    })
      .select("_id code name attributeType useInFilter useInSchema status isActive isDeleted")
      .lean();

    let allowedAttributeCodes = null;
    if (product.attributeSetId) {
      const attributeSet = await AttributeSet.findOne({
        _id: product.attributeSetId,
        isDeleted: false,
        isActive: true,
      })
        .select("attributes")
        .lean();
      allowedAttributeCodes = resolveAllowedAttributeCodes(attributeSet, activeAttributes);
    }

    const sanitizedDynamic = sanitizeDynamicProductAttributes(
      {
        attributes: product.attributes,
        productAttributes: product.productAttributes,
        specificationAttributes: product.specificationAttributes,
        variantAttributes: product.variantAttributes,
      },
      activeAttributes,
      { allowedAttributeCodes },
    );
    Object.assign(product, sanitizedDynamic);

    const requestedSlug =
      Object.prototype.hasOwnProperty.call(nextPayload, "slug")
        ? normalizeSlugForConflictResolution(nextPayload.slug)
        : "";
    if (requestedSlug) {
      await releaseSlugFromDeletedProducts(requestedSlug, id);
    }

    try {
      await product.save();
    } catch (saveError) {
      if (isDuplicateSlugError(saveError)) {
        await releaseSlugFromDeletedProducts(product.slug, id);
        await product.save();
      } else {
        throw saveError;
      }
    }

    const redirectUpdated = await upsertProductSlugRedirect(previousSlug, product.slug);
    await revalidateAndWarmStaticPaths(request, {
      paths: uniquePaths([
        ...previousStaticPaths,
        ...(await getProductStaticPathSet(product.toObject())),
        ...PRODUCT_LISTING_REVALIDATE_PATHS,
      ]),
      tags: [getProductDetailCacheTag(previousSlug), getProductDetailCacheTag(product.slug)],
      warm: false,
    });
    if (redirectUpdated) {
      invalidateRedirectCache();
    }

    return NextResponse.json({
      success: true,
      message: "Product updated successfully.",
      product: product.toObject(),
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
      { success: false, message: "Failed to update product." },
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
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const redirectConfig = body?.redirectConfig && typeof body.redirectConfig === "object"
      ? body.redirectConfig
      : null;

    await connectToDatabase();

    const product = await Product.findById(id);
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = await getProductStaticPathSet(product.toObject());
    const previousSlug = String(product.slug || "").trim();
    let createdRedirect = null;
    if (redirectConfig?.createRedirect === true && product?.slug) {
      const oldUrl = `/product/${product.slug}`;
      const targetMode = String(redirectConfig?.targetMode || "").trim().toLowerCase();
      const redirectType =
        targetMode === "gone"
          ? 410
          : Number.parseInt(String(redirectConfig?.redirectType || "301"), 10);
      const newUrl = redirectType === 410 ? "" : String(redirectConfig?.newUrl || "").trim();

      const existingRedirect = await Redirect.findOne({ oldUrl }).select("_id").lean();
      const validation = await validateRedirectInput(
        {
          oldUrl,
          newUrl,
          redirectType: [301, 302, 410].includes(redirectType) ? redirectType : 301,
          status: "active",
        },
        { excludeId: existingRedirect?._id?.toString?.() || "" },
      );

      if (validation.errors.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: validation.errors[0],
            errors: validation.errors,
          },
          { status: 400 },
        );
      }

      createdRedirect = await Redirect.findOneAndUpdate(
        { oldUrl: validation.value.oldUrl },
        {
          $set: {
            newUrl: validation.value.newUrl,
            redirectType: validation.value.redirectType,
            status: "active",
          },
          $setOnInsert: {
            oldUrl: validation.value.oldUrl,
            hitsCount: 0,
            createdBy: auth.admin.id || null,
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
      ).lean();
    }

    if (!product.isDeleted) {
      product.isDeleted = true;
      await product.save();
    }
    await revalidateAndWarmStaticPaths(request, {
      paths: uniquePaths([...previousStaticPaths, ...PRODUCT_LISTING_REVALIDATE_PATHS]),
      tags: [getProductDetailCacheTag(previousSlug)],
      warm: false,
    });

    if (createdRedirect) {
      invalidateRedirectCache();
    }

    return NextResponse.json({
      success: true,
      message: "Product soft-deleted successfully.",
      redirectCreated: Boolean(createdRedirect),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete product." },
      { status: 500 },
    );
  }
}
