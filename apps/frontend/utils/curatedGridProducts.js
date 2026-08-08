/**
 * The products a curated grid renders — the single source for anything that has
 * to agree with what is on the page.
 *
 * The business curates these datasets from admin and selects on STOCK QUANTITY.
 * Refurbished stock arrives in quantity only for high-demand models, and
 * low-quantity units are kept off the landing pages deliberately because they
 * sell out within days. So the datasets are the source of truth for "what we
 * actually sell", and the wider catalogue is a long tail that is not promoted.
 *
 * DO NOT add selection logic here. No filtering, no ranking, no supplementing,
 * no second-guessing the team's picks. This module resolves; it does not choose.
 * A previous version of the price table queried the whole catalogue and produced
 * a floor of ₹15,000 against a real floor of ₹19,000.
 *
 * Ordering mirrors app/api/product-datasets/[slug]/route.js exactly: sort the
 * dataset entries by `priority` ascending, slice to the limit, then resolve.
 */
import { cache } from "react";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import ProductDataSet from "@/models/ProductDataSet";

const PRODUCT_FIELDS =
  "title slug basePrice comparePrice stock stockStatus images warranty " +
  "attributes.warranty productAttributes filterAttributeIndex " +
  "variations.price variations.comparePrice variations.stock " +
  "variations.stockStatus variations.options variations.ram variations.storage";

function clampLimit(value, fallback = 8) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(Math.max(Math.round(parsed), 1), 20);
}

export const resolveCuratedDatasetProducts = cache(async (slug, limit = 8) => {
  const safeSlug = String(slug || "").trim();
  if (!safeSlug) {
    return [];
  }
  const safeLimit = clampLimit(limit, 8);

  await connectToDatabase();
  const dataSet = await ProductDataSet.findOne({
    slug: safeSlug,
    isDeleted: false,
    isActive: { $ne: false },
  })
    .select("products")
    .lean();

  const entries = [...(dataSet?.products || [])]
    .sort((a, b) => Number(a?.priority || 0) - Number(b?.priority || 0))
    .slice(0, safeLimit);

  const products = await Product.find({
    _id: { $in: entries.map((entry) => entry?.productId).filter(Boolean) },
    isDeleted: false,
    isActive: true,
  })
    .select(PRODUCT_FIELDS)
    .lean();

  const byId = new Map(products.map((item) => [String(item._id), item]));
  const curated = entries.map((entry) => byId.get(String(entry?.productId))).filter(Boolean);
  if (curated.length >= safeLimit) {
    return curated;
  }

  // PADDING — this exists to MATCH THE GRID, not because it is a good idea.
  //
  // ProductDataSetGridSection tops a short dataset up to `limit` from
  // /api/products?limit=min(limit*3,50)&sort=newest&fields=card. Those padded
  // products ARE on the page, and brief 15.0 §2 says schema must not drop
  // products that are on the page — so schema has to pad identically or the two
  // diverge. The query below reproduces that endpoint exactly:
  //   filter { isDeleted: false, isActive: true }   (route.js base filter)
  //   sort   { createdAt: -1 }                      (parseSort "newest")
  //   limit  min(safeLimit * 3, 50)
  // If any of those three change in app/api/products/route.js, change them here
  // too — a silent divergence is a schema/content mismatch nobody will notice.
  //
  // FLAGGED, NOT CHANGED (brief 15.2b §3): padding contradicts the curation
  // principle in 15.0. The team keeps low-quantity products OFF the main pages
  // deliberately, and this quietly puts arbitrary newest products back on them.
  // That is a business decision affecting every city page, not this build.
  const taken = new Set(curated.map((item) => String(item._id)));
  const padding = await Product.find({ isDeleted: false, isActive: true })
    .sort({ createdAt: -1 })
    .limit(Math.min(safeLimit * 3, 50))
    .select(PRODUCT_FIELDS)
    .lean();

  for (const product of padding) {
    if (curated.length >= safeLimit) {
      break;
    }
    const id = String(product?._id || "");
    if (!id || taken.has(id)) {
      continue;
    }
    taken.add(id);
    curated.push(product);
  }

  return curated;
});

/**
 * Every product rendered on the page, deduplicated by slug, first-seen wins.
 *
 * NOTE the dedup key is the product SLUG. The 1-year and 3-year listings of the
 * same laptop are different products with different slugs and different prices.
 * Both are legitimate and both survive. Do not dedup on model name.
 *
 * @param {Array<{slug: string, limit?: number}>} sections the grids the page renders
 */
export async function resolveRenderedGridProducts(sections) {
  const seen = new Map();
  for (const section of Array.isArray(sections) ? sections : []) {
    const products = await resolveCuratedDatasetProducts(section?.slug, section?.limit);
    for (const product of products) {
      const slug = String(product?.slug || "").trim();
      if (slug && !seen.has(slug)) {
        seen.set(slug, product);
      }
    }
  }
  return [...seen.values()];
}
