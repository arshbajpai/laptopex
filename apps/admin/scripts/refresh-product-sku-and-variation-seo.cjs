/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

function loadEnv(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) {
      continue;
    }
    const index = line.indexOf("=");
    if (index === -1) {
      continue;
    }
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    out[key] = value;
  }
  return out;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeSkuInput(value) {
  return normalizeText(value)
    .replace(/-\d+$/, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .toUpperCase();
}

function buildProductSku(product) {
  const fromSlug = normalizeSkuInput(product?.slug);
  if (fromSlug) {
    return fromSlug;
  }

  const fromTitle = normalizeSkuInput(product?.title);
  if (fromTitle) {
    return fromTitle;
  }

  const fromExisting = normalizeSkuInput(product?.sku);
  if (fromExisting) {
    return fromExisting;
  }

  return "LAPTOPEX-PRODUCT";
}

function buildVariationDescriptor(variation) {
  const options = Array.isArray(variation?.options) ? variation.options : [];
  const optionValues = options.map((item) => normalizeText(item?.value)).filter(Boolean);
  if (optionValues.length > 0) {
    return optionValues.join(" / ");
  }

  const fallback = [normalizeText(variation?.ram), normalizeText(variation?.storage)].filter(Boolean);
  return fallback.join(" / ");
}

function buildVariationSku(productSku, variation, index) {
  const options = Array.isArray(variation?.options) ? variation.options : [];
  const optionTokens = options
    .map((item) => {
      const code = normalizeSkuInput(item?.code);
      const value = normalizeSkuInput(item?.value);
      if (!value) {
        return "";
      }
      return code ? `${code}-${value}` : value;
    })
    .filter(Boolean);

  if (optionTokens.length > 0) {
    return `${productSku}-${optionTokens.join("-")}`;
  }

  const fallback = normalizeSkuInput(`${variation?.ram || ""}-${variation?.storage || ""}`);
  if (fallback) {
    return `${productSku}-${fallback}`;
  }

  return `${productSku}-VAR-${index + 1}`;
}

function buildVariationSeo(productTitle, descriptor) {
  const title = normalizeText(productTitle);
  const details = normalizeText(descriptor);
  const metaTitle = details ? `${title} - ${details}` : title;
  const metaDescription = details
    ? `Buy ${title} (${details}) from LaptopEx with warranty support and pan-India service.`
    : `Buy ${title} from LaptopEx with warranty support and pan-India service.`;

  return {
    metaTitle,
    metaDescription,
    canonical: "",
    index: true,
  };
}

async function run() {
  const env = loadEnv(path.join(process.cwd(), ".env.local"));
  const client = new MongoClient(env.MONGODB_URI);

  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");
  const products = db.collection("products");

  const cursor = products.find(
    { isDeleted: { $ne: true } },
    {
      projection: {
        _id: 1,
        title: 1,
        slug: 1,
        sku: 1,
        variations: 1,
      },
    },
  );

  const updates = [];
  let scanned = 0;

  for await (const product of cursor) {
    scanned += 1;
    const nextProductSku = buildProductSku(product);
    const sourceVariations = Array.isArray(product.variations) ? product.variations : [];

    const usedVariationSkus = new Set();
    const nextVariations = sourceVariations.map((variation, index) => {
      const baseSku = buildVariationSku(nextProductSku, variation, index);
      let nextSku = baseSku;
      let counter = 2;
      while (usedVariationSkus.has(nextSku)) {
        nextSku = `${baseSku}-V${counter}`;
        counter += 1;
      }
      usedVariationSkus.add(nextSku);

      const descriptor = buildVariationDescriptor(variation);
      const nextSeo = buildVariationSeo(product.title, descriptor);

      return {
        ...variation,
        sku: nextSku,
        seo: nextSeo,
      };
    });

    updates.push({
      updateOne: {
        filter: { _id: product._id },
        update: {
          $set: {
            sku: nextProductSku,
            variations: nextVariations,
            updatedAt: new Date(),
          },
        },
      },
    });
  }

  if (updates.length === 0) {
    console.log("No products found.");
    await client.close();
    return;
  }

  const result = await products.bulkWrite(updates, { ordered: false });
  console.log(
    JSON.stringify(
      {
        scanned,
        matched: result.matchedCount,
        modified: result.modifiedCount,
      },
      null,
      2,
    ),
  );

  await client.close();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
