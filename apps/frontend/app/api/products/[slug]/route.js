import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Category from "@/models/Category";
import { getReviewSummaryForProduct } from "@/utils/reviewSummary";
import { resolveProductCardPricing } from "@/utils/productCardPricing";

const CATEGORY_BREADCRUMB_ORDER = ["base_category", "brand", "processor", "generation"];

const CATEGORY_TYPE_MATCHERS = {
  base_category: {
    names: new Set(["refurbished laptops", "base category", "base_category"]),
    slugs: new Set(["refurbished-laptops", "base-category", "base_category"]),
  },
  brand: {
    names: new Set(["brand"]),
    slugs: new Set(["brand"]),
  },
  processor: {
    names: new Set(["processor"]),
    slugs: new Set(["processor"]),
  },
  generation: {
    names: new Set(["generation"]),
    slugs: new Set(["generation"]),
  },
  price: {
    names: new Set(["price"]),
    slugs: new Set(["price"]),
  },
};

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeBooleanish(value) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value === 1;
  }
  const normalized = normalizeText(value).toLowerCase();
  return normalized === "true" || normalized === "1";
}

function normalizeName(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, " ");
}

function normalizeSlug(value) {
  return normalizeText(value).toLowerCase();
}

function resolveCategoryType(category) {
  if (!category || typeof category !== "object") {
    return "";
  }

  const name = normalizeName(category.name);
  const slug = normalizeSlug(category.slug);

  const matchedType = Object.entries(CATEGORY_TYPE_MATCHERS).find(([, matcher]) => {
    return matcher.names.has(name) || matcher.slugs.has(slug);
  });

  return matchedType ? matchedType[0] : "";
}

function buildLineage(categoryById, startId) {
  const lineage = [];
  const visited = new Set();
  let current = categoryById.get(String(startId));

  while (current && !visited.has(String(current._id))) {
    lineage.push(current);
    visited.add(String(current._id));
    current = current.parentId ? categoryById.get(String(current.parentId)) : null;
  }

  return lineage;
}

function selectBreadcrumbCategoryFromLineage(lineage, type) {
  if (!Array.isArray(lineage) || lineage.length === 0 || !type) {
    return null;
  }

  if (type === "base_category") {
    return lineage.find((item) => resolveCategoryType(item) === "base_category") || null;
  }

  const directCategory = lineage[0];
  if (directCategory && resolveCategoryType(directCategory) !== type) {
    return directCategory;
  }

  const genericNode = lineage.find((item) => resolveCategoryType(item) === type);
  return genericNode || directCategory || null;
}

function buildDynamicBreadcrumbCategories(categoryById, categoryIdsInOrder) {
  const selectedByType = new Map();
  let baseCategoryCandidate = null;

  categoryIdsInOrder.forEach((categoryId) => {
    const lineage = buildLineage(categoryById, categoryId);
    if (lineage.length === 0) {
      return;
    }

    const explicitBase = lineage.find((item) => resolveCategoryType(item) === "base_category");
    if (explicitBase && !baseCategoryCandidate) {
      baseCategoryCandidate = explicitBase;
    }

    const typeNode = lineage.find((item) => resolveCategoryType(item));
    const type = resolveCategoryType(typeNode);
    if (!type || type === "price") {
      return;
    }

    if (!selectedByType.has(type)) {
      const pickedCategory = selectBreadcrumbCategoryFromLineage(lineage, type);
      if (pickedCategory) {
        selectedByType.set(type, {
          type,
          name: pickedCategory.name,
          slug: pickedCategory.slug,
        });
      }
    }
  });

  if (!selectedByType.has("base_category") && baseCategoryCandidate) {
    selectedByType.set("base_category", {
      type: "base_category",
      name: baseCategoryCandidate.name,
      slug: baseCategoryCandidate.slug,
    });
  }

  return CATEGORY_BREADCRUMB_ORDER.map((type) => selectedByType.get(type)).filter(Boolean);
}

export async function GET(_request, { params }) {
  try {
    const slug = typeof params?.slug === "string" ? params.slug.trim() : "";

    if (!slug) {
      return NextResponse.json(
        { success: false, message: "Invalid product slug." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const product = await Product.findOne({
      slug,
      isDeleted: false,
      isActive: true,
    }).lean();

    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    const categoryIds = Array.isArray(product.categoryIds)
      ? product.categoryIds.filter(Boolean)
      : [];
    if (categoryIds.length === 0 && product.categoryId) {
      categoryIds.push(product.categoryId);
    }

    const directCategories = categoryIds.length
      ? await Category.find({
          _id: { $in: categoryIds },
          isDeleted: false,
          isActive: true,
        })
          .select("_id name slug parentId")
          .lean()
      : [];

    const categoryById = new Map(
      directCategories.map((item) => [String(item._id), item]),
    );

    const loadedParentIds = new Set();
    let pendingParentIds = Array.from(
      new Set(
        directCategories
          .map((item) => (item.parentId ? String(item.parentId) : ""))
          .filter(Boolean),
      ),
    );

    while (pendingParentIds.length > 0) {
      const ancestorDocs = await Category.find({
        _id: { $in: pendingParentIds },
        isDeleted: false,
        isActive: true,
      })
        .select("_id name slug parentId")
        .lean();

      if (ancestorDocs.length === 0) {
        break;
      }

      const nextPendingIds = new Set();

      ancestorDocs.forEach((item) => {
        const id = String(item._id);
        categoryById.set(id, item);
        loadedParentIds.add(id);

        if (item.parentId) {
          const parentId = String(item.parentId);
          if (!loadedParentIds.has(parentId) && !categoryById.has(parentId)) {
            nextPendingIds.add(parentId);
          }
        }
      });

      pendingParentIds = Array.from(nextPendingIds);
    }

    const orderedCategories = categoryIds
      .map((id) => categoryById.get(String(id)))
      .filter(Boolean)
      .map((item) => ({
        name: item.name,
        slug: item.slug,
      }));

    const breadcrumbCategories = buildDynamicBreadcrumbCategories(categoryById, categoryIds);

    if (orderedCategories.length > 0) {
      product.category = orderedCategories[0];
      product.categories = orderedCategories;
    }
    if (breadcrumbCategories.length > 0) {
      product.breadcrumbCategories = breadcrumbCategories;
    }

    const rawPriceSeoDescription =
      product?.priceSeoDescription && typeof product.priceSeoDescription === "object"
        ? product.priceSeoDescription
        : {};
    product.priceSeoDescription = {
      showOnProductPage: normalizeBooleanish(rawPriceSeoDescription.showOnProductPage),
      content: normalizeText(rawPriceSeoDescription.content),
    };

    const [relatedProducts, reviewSummary] = await Promise.all([
      Product.find({
        _id: { $ne: product._id },
        isDeleted: false,
        isActive: true,
        ...(categoryIds.length > 0
          ? {
              $or: [
                { categoryId: { $in: categoryIds } },
                { categoryIds: { $in: categoryIds } },
              ],
            }
          : {}),
      })
        .sort({ createdAt: -1 })
        .limit(4)
        .lean(),
      getReviewSummaryForProduct(product._id),
    ]);

    product.reviewSummary = reviewSummary;

    return NextResponse.json({
      success: true,
      product,
      relatedProducts: relatedProducts.map((item) => ({
        ...item,
        ...resolveProductCardPricing(item),
      })),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch product details." },
      { status: 500 },
    );
  }
}
