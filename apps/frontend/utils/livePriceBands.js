/**
 * Price bands, computed from the CURATED GRID DATASETS a page renders.
 *
 * Earlier this queried the whole catalogue and produced ₹15,000 – ₹49,500,
 * which contradicted the business. The catalogue is a long tail of low-quantity
 * units that are deliberately not promoted; the grid is what we actually sell.
 * Never widen this source. See utils/curatedGridProducts.js.
 *
 * Band prices are VARIATION-level, because a card carries one price but spans
 * several configurations — a product listed "8/16 GB" has two real prices. The
 * headline floor and ceiling are CARD-level, matching what the grid prints.
 *
 * "In stock" uses the SAME rule as utils/productCardPricing.js and
 * utils/cityStructuredData.js — variation-level stockStatus, falling back to
 * stock > 0. Three definitions of the same thing would be three bugs waiting.
 */
import { resolveRenderedGridProducts } from "@/utils/curatedGridProducts";

function normalizeStockStatus(item) {
  const status = String(item?.stockStatus || "").trim().toLowerCase();
  if (status === "in_stock" || status === "out_of_stock") {
    return status;
  }
  return Number(item?.stock) > 0 ? "in_stock" : "out_of_stock";
}

function inr(amount) {
  return `₹${Number(amount).toLocaleString("en-IN")}`;
}

function attrValues(product, code) {
  return (product?.filterAttributeIndex || []).find((item) => item.code === code)?.values || [];
}

/** Card price, mirroring resolveProductCardPricing(): first in-stock variation. */
function cardPrice(product) {
  const variations = Array.isArray(product?.variations) ? product.variations : [];
  if (variations.length === 0) {
    return Number(product?.basePrice) || 0;
  }
  const preferred =
    variations.find((item) => normalizeStockStatus(item) === "in_stock") || variations[0];
  return Number(preferred?.price) || Number(product?.basePrice) || 0;
}

// Band selectors, keyed to `match` in the page's priceBands.rows. RAM and
// storage come from the VARIATION, not the product — a product listed as
// "8/16 GB" has one basePrice but two different real prices, and grouping on
// the product-level attribute silently merges them.
const BAND_MATCHERS = {
  "i5-8-256": (pt) => pt.cpu === "i5" && pt.ram === "8GB" && pt.ssd === "256GB SSD",
  "i5-16-256": (pt) => pt.cpu === "i5" && pt.ram === "16GB" && pt.ssd === "256GB SSD",
  "i7-8-256": (pt) => pt.cpu === "i7" && pt.ram === "8GB" && pt.ssd === "256GB SSD",
  "i7-16-256": (pt) => pt.cpu === "i7" && pt.ram === "16GB" && pt.ssd === "256GB SSD",
  // Matched on the two models the row LABEL names, not on "any 10th gen or
  // newer". The broader rule reached ₹49,500 and would have made this row
  // exceed the page's own published ceiling of ₹45,500.
  "recent-gen": (pt) => /5320|840 G8/i.test(pt.title),
};

/**
 * Fill `price` on each band row from the live curated grid.
 *
 * A row with no match in the grid falls back to `fallbackPrice` rather than
 * rendering an empty cell — the table must never ship with a hole in it
 * (Part 14, item 3). A failed query returns the rows untouched: a stale table
 * beats a broken page.
 *
 * @param {object} priceBands the authored priceBands block
 * @param {Array<{slug: string, limit?: number}>} sections the grids on the page
 */
export async function resolveLivePriceBands(priceBands, sections) {
  if (!priceBands?.rows?.length || !sections?.length) {
    return priceBands;
  }

  let grid;
  try {
    grid = await resolveRenderedGridProducts(sections);
  } catch {
    return priceBands;
  }
  if (!grid || grid.length === 0) {
    return priceBands;
  }

  const points = [];
  const cardPrices = [];
  for (const product of grid) {
    const price = cardPrice(product);
    if (price > 0) {
      cardPrices.push(price);
    }

    const cpu = (attrValues(product, "processor")[0] || "").replace("Intel Core ", "");
    const title = String(product?.title || "");
    const variations = Array.isArray(product?.variations) ? product.variations : [];

    if (variations.length === 0) {
      if (normalizeStockStatus(product) === "in_stock" && price > 0) {
        points.push({
          price,
          cpu,
          title,
          ram: attrValues(product, "ram")[0] || "",
          ssd: attrValues(product, "ssd")[0] || "",
        });
      }
      continue;
    }

    for (const variation of variations) {
      if (normalizeStockStatus(variation) !== "in_stock") {
        continue;
      }
      const variationPrice = Number(variation?.price) || Number(product?.basePrice);
      if (!(variationPrice > 0)) {
        continue;
      }
      const option = (code) =>
        (variation?.options || []).find((item) => item.code === code)?.value || "";
      points.push({
        price: variationPrice,
        cpu,
        title,
        ram: option("ram") || variation?.ram || "",
        ssd: option("ssd") || variation?.storage || "",
      });
    }
  }

  const rows = priceBands.rows.map((row) => {
    const matcher = BAND_MATCHERS[row.match];
    if (!matcher) {
      return row;
    }
    const hits = points
      .filter(matcher)
      .map((item) => item.price)
      .sort((a, b) => a - b);
    if (hits.length === 0) {
      return { ...row, price: row.fallbackPrice || row.price };
    }
    return { ...row, price: `${inr(hits[0])} – ${inr(hits[hits.length - 1])}` };
  });

  const sortedCards = [...cardPrices].sort((a, b) => a - b);
  return {
    ...priceBands,
    rows,
    live: {
      floor: sortedCards[0] || null,
      ceiling: sortedCards[sortedCards.length - 1] || null,
      sampleSize: grid.length,
    },
  };
}

/**
 * The meta description and the schema priceRange carry a STATIC floor that
 * cannot be computed at render time. Brief 15.3: "this number will drift."
 *
 * Same pattern as the GBP rating staleness warning — surface it at build time
 * rather than letting a false claim sit on an indexed page.
 */
export function warnOnPriceFloorDrift(liveFloor, staticFloorDisplay) {
  if (process.env.NEXT_PHASE !== "phase-production-build") {
    return;
  }
  if (!Number.isFinite(liveFloor)) {
    return;
  }
  const staticFloor = Number(String(staticFloorDisplay || "").replace(/[^\d]/g, ""));
  if (!Number.isFinite(staticFloor) || staticFloor === liveFloor) {
    return;
  }
  console.warn(
    `\n[price-floor] The curated grid floor is now ${inr(liveFloor)}, but the ` +
      `static floor still says ${inr(staticFloor)}.\n` +
      "  That figure is printed in the meta description and the ElectronicsStore\n" +
      "  priceRange on an indexed page. Update config/gurgaon-page-content.js\n" +
      "  (display, rangeDisplay AND verifiedOn) and config/gbp-listings.js.\n",
  );
}
