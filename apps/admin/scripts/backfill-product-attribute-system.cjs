/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function parseEnvText(text) {
  const result = {};
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function titleFromCode(code) {
  return normalizeText(code)
    .split("_")
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

function inferWarrantyFromTitle(title) {
  const source = normalizeText(title).toLowerCase();
  if (/\b3\s*year\b/.test(source)) {
    return "3 Year";
  }
  if (/\b2\s*year\b/.test(source)) {
    return "2 Year";
  }
  return "1 Year";
}

function inferAttributeConfig(attribute) {
  const taxonomy = normalizeCode(attribute?.source?.wpTaxonomy || "");
  const nameCode = normalizeCode(attribute?.name || "");
  const rawCode = normalizeCode(attribute?.code || taxonomy || nameCode || attribute?.slug || "");
  const haystack = `${taxonomy} ${nameCode} ${rawCode}`;

  const config = {
    code: rawCode || "custom_attribute",
    attributeType: "specification",
    inputType: Array.isArray(attribute?.terms) && attribute.terms.length > 0 ? "dropdown" : "text",
    useInFilter: false,
    useInSchema: false,
    productAttributeKey: "custom",
  };

  if (/\bram\b|\bmemory\b/.test(haystack)) {
    config.code = "ram";
    config.attributeType = "variant";
    config.useInFilter = true;
    config.useInSchema = true;
    config.productAttributeKey = "ram";
    return config;
  }

  if (/\bstorage\b|\bssd\b|\bhdd\b/.test(haystack)) {
    config.code = "ssd";
    config.attributeType = "variant";
    config.useInFilter = true;
    config.useInSchema = true;
    config.productAttributeKey = "storage";
    return config;
  }

  if (/\bprocessor\b|\bcpu\b/.test(haystack)) {
    config.code = "processor";
    config.attributeType = "product";
    config.useInFilter = true;
    config.useInSchema = true;
    config.productAttributeKey = "processor";
    return config;
  }

  if (/\bstanding_screen_display_size\b|\bscreen\b|\bdisplay\b/.test(haystack)) {
    config.code = "display_size";
    config.attributeType = "product";
    config.useInFilter = true;
    config.useInSchema = true;
    config.productAttributeKey = "screenSize";
    return config;
  }

  if (/\bgeneration\b|\bgen\b/.test(haystack)) {
    config.code = "generation";
    config.attributeType = "product";
    config.useInFilter = true;
    config.useInSchema = true;
    config.productAttributeKey = "generation";
    return config;
  }

  if (/\bcondition\b|\brefurbished\b/.test(haystack)) {
    config.code = "condition";
    config.attributeType = "product";
    config.useInFilter = true;
    config.useInSchema = true;
    return config;
  }

  if (/\bwarranty\b/.test(haystack)) {
    config.code = "warranty";
    config.attributeType = "product";
    config.useInFilter = true;
    config.useInSchema = true;
    return config;
  }

  if (/\bbrand\b|\bmanufacturer\b/.test(haystack)) {
    config.code = "brand";
    config.attributeType = "product";
    config.useInFilter = true;
    config.useInSchema = true;
    return config;
  }

  if (/\bwifi\b|\bwi_fi\b/.test(haystack)) {
    config.code = "wifi";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  if (/\bbluetooth\b/.test(haystack)) {
    config.code = "bluetooth";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  if (/\busb\b|\bport\b/.test(haystack)) {
    config.code = "usb_ports";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  if (/\bwebcam\b|\bcamera\b/.test(haystack)) {
    config.code = "webcam";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  if (/\bbattery\b/.test(haystack)) {
    config.code = "battery";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  if (/\bgraphic\b|\bgpu\b/.test(haystack)) {
    config.code = "graphics";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  if (/\bkeyboard\b/.test(haystack)) {
    config.code = "keyboard";
    config.attributeType = "specification";
    config.useInSchema = true;
    return config;
  }

  return config;
}

function sortOrderForCode(code) {
  const map = {
    brand: 10,
    processor: 20,
    generation: 30,
    display_size: 40,
    condition: 50,
    warranty: 60,
    ram: 70,
    ssd: 80,
    wifi: 90,
    bluetooth: 100,
    usb_ports: 110,
    graphics: 120,
    battery: 130,
    webcam: 140,
    keyboard: 150,
  };
  return map[code] || 500;
}

function allocateUniqueCode(usedCodes, baseCode, attribute) {
  const fallback = baseCode || "custom_attribute";
  let candidate = fallback;
  if (!usedCodes.has(candidate)) {
    usedCodes.add(candidate);
    return candidate;
  }

  const taxonomySeed = normalizeCode(
    normalizeText(attribute?.source?.wpTaxonomy || "").replace(/^pa_/, ""),
  );
  const nameSeed = normalizeCode(attribute?.name || "");
  const idSeed = normalizeText(attribute?._id || "").slice(-6).toLowerCase() || "attr";
  const suffixSeed = taxonomySeed || nameSeed || idSeed;

  candidate = normalizeCode(`${fallback}_${suffixSeed}`) || `${fallback}_2`;
  if (!usedCodes.has(candidate)) {
    usedCodes.add(candidate);
    return candidate;
  }

  let counter = 2;
  while (usedCodes.has(`${candidate}_${counter}`)) {
    counter += 1;
  }
  const unique = `${candidate}_${counter}`;
  usedCodes.add(unique);
  return unique;
}

function toObjectIdOrNull(value) {
  if (!value) {
    return null;
  }
  try {
    return new ObjectId(value);
  } catch {
    return null;
  }
}

async function ensureCoreAttributes(attributesCollection) {
  const core = [
    {
      name: "Condition",
      code: "condition",
      attributeType: "product",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["Refurbished", "A Grade", "B Grade"],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Warranty",
      code: "warranty",
      attributeType: "product",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["1 Year", "2 Year", "3 Year"],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Brand",
      code: "brand",
      attributeType: "product",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["Dell", "HP", "Lenovo"],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Generation",
      code: "generation",
      attributeType: "product",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th"],
      source: { platform: "manual" },
      productAttributeKey: "generation",
    },
    {
      name: "Display Size",
      code: "display_size",
      attributeType: "product",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["12.5 inch", "13.3 inch", "14 inch", "15.6 inch"],
      source: { platform: "manual" },
      productAttributeKey: "screenSize",
    },
    {
      name: "RAM",
      code: "ram",
      attributeType: "variant",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["4GB", "8GB", "16GB", "32GB"],
      source: { platform: "manual" },
      productAttributeKey: "ram",
    },
    {
      name: "SSD",
      code: "ssd",
      attributeType: "variant",
      inputType: "dropdown",
      useInFilter: true,
      useInSchema: true,
      terms: ["128GB SSD", "256GB SSD", "512GB SSD", "1TB SSD"],
      source: { platform: "manual" },
      productAttributeKey: "storage",
    },
    {
      name: "WiFi",
      code: "wifi",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Bluetooth",
      code: "bluetooth",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "USB Ports",
      code: "usb_ports",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Webcam",
      code: "webcam",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Battery",
      code: "battery",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Graphics",
      code: "graphics",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
    {
      name: "Keyboard",
      code: "keyboard",
      attributeType: "specification",
      inputType: "text",
      useInFilter: false,
      useInSchema: true,
      terms: [],
      source: { platform: "manual" },
      productAttributeKey: "custom",
    },
  ];

  let created = 0;
  for (const item of core) {
    const terms = (item.terms || []).map((termName) => ({
      name: termName,
      slug: normalizeCode(termName).replace(/_/g, "-"),
    }));
    const result = await attributesCollection.updateOne(
      { code: item.code },
      {
        $setOnInsert: {
          name: item.name,
          slug: item.code.replace(/_/g, "-"),
          code: item.code,
          description: "",
          attributeType: item.attributeType,
          inputType: item.inputType,
          productAttributeKey: item.productAttributeKey,
          source: item.source,
          terms,
          sortOrder: sortOrderForCode(item.code),
          useInFilter: item.useInFilter,
          useInSchema: item.useInSchema,
          status: "active",
          isActive: true,
          isDeleted: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
    if (result.upsertedCount > 0) {
      created += 1;
    }
  }
  return created;
}

function upsertAttributeItem(collectionMap, attributeDoc, value) {
  const normalizedValue = normalizeText(value);
  if (!attributeDoc || !normalizedValue) {
    return;
  }
  if (!collectionMap.has(attributeDoc.code)) {
    collectionMap.set(attributeDoc.code, {
      attributeId: attributeDoc._id,
      code: attributeDoc.code,
      name: attributeDoc.name,
      value: normalizedValue,
    });
  }
}

async function run() {
  const projectRoot = process.cwd();
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };
  const uri = env.MONGODB_URI || "";
  const dbName = env.MONGODB_DB || "laptopex";

  if (!uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);

  const attributesCollection = db.collection("attributes");
  const productsCollection = db.collection("products");

  await attributesCollection.updateMany(
    { "source.wpTaxonomy": "" },
    { $unset: { "source.wpTaxonomy": "" }, $set: { updatedAt: new Date() } },
  );

  const rawAttributes = await attributesCollection.find({ isDeleted: false }).toArray();

  const attributeUpdatePlan = [];
  const usedCodes = new Set();
  for (const attribute of rawAttributes) {
    const inferred = inferAttributeConfig(attribute);
    const uniqueCode = allocateUniqueCode(usedCodes, inferred.code, attribute);
    attributeUpdatePlan.push({ attribute, inferred, uniqueCode });
  }

  let attributesUpdated = 0;
  for (const { attribute, inferred, uniqueCode } of attributeUpdatePlan) {
    const normalizedTerms = Array.isArray(attribute?.terms)
      ? attribute.terms
          .map((term) => ({
            name: normalizeText(term?.name),
            slug: normalizeText(term?.slug) || normalizeCode(term?.name).replace(/_/g, "-"),
            source: term?.source?.wpTermId ? { wpTermId: Number(term.source.wpTermId) } : undefined,
          }))
          .filter((term) => term.name && term.slug)
      : [];

    const update = {
      code: uniqueCode,
      attributeType: inferred.attributeType,
      inputType: normalizedTerms.length > 0 ? "dropdown" : inferred.inputType,
      useInFilter: inferred.attributeType === "specification" ? false : inferred.useInFilter,
      useInSchema: inferred.useInSchema,
      productAttributeKey: inferred.productAttributeKey,
      sortOrder: sortOrderForCode(inferred.code),
      status: "active",
      isActive: true,
      isDeleted: false,
      terms: normalizedTerms,
      updatedAt: new Date(),
    };

    await attributesCollection.updateOne({ _id: attribute._id }, { $set: update });
    attributesUpdated += 1;
  }

  const createdCoreAttributes = await ensureCoreAttributes(attributesCollection);
  const attributes = await attributesCollection.find({ isDeleted: false, isActive: true }).toArray();

  const attributeByCode = new Map();
  attributes.forEach((attribute) => {
    const code = normalizeCode(attribute.code);
    if (!code) {
      return;
    }
    attributeByCode.set(code, {
      _id: attribute._id,
      code,
      name: attribute.name || titleFromCode(code),
      attributeType: attribute.attributeType || "specification",
      useInFilter: Boolean(attribute.useInFilter),
      useInSchema: Boolean(attribute.useInSchema),
    });
  });

  const products = await productsCollection.find({ isDeleted: false }).toArray();
  let productsUpdated = 0;
  let variableProducts = 0;

  for (const product of products) {
    const currentAttributes = product?.attributes || {};
    const productAttributeMap = new Map();
    const specificationAttributeMap = new Map();

    const existingProductAttributes = Array.isArray(product?.productAttributes)
      ? product.productAttributes
      : [];
    existingProductAttributes.forEach((item) => {
      const code = normalizeCode(item?.code);
      const value = normalizeText(item?.value);
      if (!code || !value) {
        return;
      }
      const attr = attributeByCode.get(code);
      if (!attr) {
        return;
      }
      productAttributeMap.set(code, {
        attributeId: attr._id,
        code,
        name: attr.name,
        value,
      });
    });

    const existingSpecificationAttributes = Array.isArray(product?.specificationAttributes)
      ? product.specificationAttributes
      : [];
    existingSpecificationAttributes.forEach((item) => {
      const code = normalizeCode(item?.code);
      const value = normalizeText(item?.value);
      if (!code || !value) {
        return;
      }
      const attr = attributeByCode.get(code);
      if (!attr) {
        return;
      }
      specificationAttributeMap.set(code, {
        attributeId: attr._id,
        code,
        name: attr.name,
        value,
      });
    });

    const processorAttr = attributeByCode.get("processor");
    const displayAttr = attributeByCode.get("display_size");
    const generationAttr = attributeByCode.get("generation");
    const brandAttr = attributeByCode.get("brand");
    const conditionAttr = attributeByCode.get("condition");
    const warrantyAttr = attributeByCode.get("warranty");

    upsertAttributeItem(productAttributeMap, processorAttr, currentAttributes.processor);
    upsertAttributeItem(productAttributeMap, displayAttr, currentAttributes.screenSize);
    upsertAttributeItem(productAttributeMap, generationAttr, currentAttributes.generation);
    upsertAttributeItem(productAttributeMap, brandAttr, product.brand);

    if (!productAttributeMap.has("condition") && conditionAttr) {
      productAttributeMap.set("condition", {
        attributeId: conditionAttr._id,
        code: conditionAttr.code,
        name: conditionAttr.name,
        value: "Refurbished",
      });
    }

    if (!productAttributeMap.has("warranty") && warrantyAttr) {
      productAttributeMap.set("warranty", {
        attributeId: warrantyAttr._id,
        code: warrantyAttr.code,
        name: warrantyAttr.name,
        value: inferWarrantyFromTitle(product?.title),
      });
    }

    const normalizedVariations = [];
    const variantValueMap = new Map();
    const variationRows = Array.isArray(product?.variations) ? product.variations : [];

    variationRows.forEach((row) => {
      const price = Number(row?.price);
      if (!Number.isFinite(price) || price < 0) {
        return;
      }

      const ramValue = normalizeText(row?.ram);
      const ssdValue = normalizeText(row?.storage || row?.ssd);
      const options = [];

      if (ramValue) {
        const ramAttr = attributeByCode.get("ram");
        options.push({
          code: "ram",
          name: ramAttr?.name || "RAM",
          value: ramValue,
        });
        if (!variantValueMap.has("ram")) {
          variantValueMap.set("ram", new Set());
        }
        variantValueMap.get("ram").add(ramValue);
      }

      if (ssdValue) {
        const ssdAttr = attributeByCode.get("ssd");
        options.push({
          code: "ssd",
          name: ssdAttr?.name || "SSD",
          value: ssdValue,
        });
        if (!variantValueMap.has("ssd")) {
          variantValueMap.set("ssd", new Set());
        }
        variantValueMap.get("ssd").add(ssdValue);
      }

      if (options.length === 0) {
        return;
      }

      const stockStatus =
        normalizeText(row?.stockStatus).toLowerCase() === "out_of_stock" ||
        Number(row?.stock || 0) <= 0
          ? "out_of_stock"
          : "in_stock";

      normalizedVariations.push({
        combinationKey: options
          .map((item) => `${item.code}:${normalizeText(item.value).toLowerCase()}`)
          .join("|"),
        options,
        ram: ramValue,
        storage: ssdValue,
        price,
        comparePrice: Number.isFinite(Number(row?.comparePrice)) ? Number(row.comparePrice) : undefined,
        stock: stockStatus === "in_stock" ? 1 : 0,
        stockStatus,
        sku: normalizeText(row?.sku),
      });
    });

    const variantAttributes = [];
    variantValueMap.forEach((values, code) => {
      const attr = attributeByCode.get(code);
      if (!attr || values.size === 0) {
        return;
      }
      variantAttributes.push({
        attributeId: attr._id,
        code: attr.code,
        name: attr.name,
        values: Array.from(values.values()),
      });
    });

    const productAttributes = Array.from(productAttributeMap.values());
    const specificationAttributes = Array.from(specificationAttributeMap.values());

    const filterIndexMap = new Map();
    const schemaIndexMap = new Map();

    const pushFilterValues = (code, name, values) => {
      const normalizedCode = normalizeCode(code);
      const cleanValues = (Array.isArray(values) ? values : [values])
        .map((entry) => normalizeText(entry))
        .filter(Boolean);
      if (!normalizedCode || cleanValues.length === 0) {
        return;
      }
      if (!filterIndexMap.has(normalizedCode)) {
        filterIndexMap.set(normalizedCode, { code: normalizedCode, name, values: new Set() });
      }
      const row = filterIndexMap.get(normalizedCode);
      cleanValues.forEach((value) => row.values.add(value));
    };

    const pushSchemaValue = (code, name, value) => {
      const normalizedCode = normalizeCode(code);
      const cleanValue = normalizeText(value);
      if (!normalizedCode || !cleanValue) {
        return;
      }
      if (!schemaIndexMap.has(normalizedCode)) {
        schemaIndexMap.set(normalizedCode, {
          code: normalizedCode,
          name,
          value: cleanValue,
        });
      }
    };

    productAttributes.forEach((item) => {
      const attr = attributeByCode.get(item.code);
      if (!attr) {
        return;
      }
      if (attr.useInFilter) {
        pushFilterValues(item.code, item.name, [item.value]);
      }
      if (attr.useInSchema) {
        pushSchemaValue(item.code, item.name, item.value);
      }
    });

    specificationAttributes.forEach((item) => {
      const attr = attributeByCode.get(item.code);
      if (!attr) {
        return;
      }
      if (attr.useInSchema) {
        pushSchemaValue(item.code, item.name, item.value);
      }
    });

    variantAttributes.forEach((item) => {
      const attr = attributeByCode.get(item.code);
      if (!attr) {
        return;
      }
      if (attr.useInFilter) {
        pushFilterValues(item.code, item.name, item.values);
      }
      if (attr.useInSchema) {
        pushSchemaValue(item.code, item.name, item.values.join(", "));
      }
    });

    const filterAttributeIndex = Array.from(filterIndexMap.values()).map((item) => ({
      code: item.code,
      name: item.name,
      values: Array.from(item.values.values()),
    }));

    const schemaAttributeIndex = Array.from(schemaIndexMap.values());

    const defaultRam = variantAttributes.find((item) => item.code === "ram")?.values?.[0] || "";
    const defaultStorage =
      variantAttributes.find((item) => item.code === "ssd")?.values?.[0] || "";

    const legacyAttributes = {
      processor:
        productAttributes.find((item) => item.code === "processor")?.value ||
        normalizeText(currentAttributes.processor),
      ram: defaultRam || normalizeText(currentAttributes.ram),
      storage: defaultStorage || normalizeText(currentAttributes.storage),
      screenSize:
        productAttributes.find((item) => item.code === "display_size")?.value ||
        normalizeText(currentAttributes.screenSize),
      generation:
        productAttributes.find((item) => item.code === "generation")?.value ||
        normalizeText(currentAttributes.generation),
    };

    const productType = normalizedVariations.length > 0 ? "variable" : "simple";
    const basePrice =
      normalizedVariations.length > 0
        ? Math.min(...normalizedVariations.map((item) => Number(item.price) || 0))
        : Number(product.basePrice) || 0;

    const comparePrice =
      normalizedVariations.length > 0
        ? undefined
        : Number.isFinite(Number(product.comparePrice))
          ? Number(product.comparePrice)
          : undefined;

    if (productType === "variable") {
      variableProducts += 1;
    }

    await productsCollection.updateOne(
      { _id: product._id },
      {
        $set: {
          attributes: legacyAttributes,
          productAttributes,
          specificationAttributes,
          variantAttributes,
          variations: normalizedVariations,
          filterAttributeIndex,
          schemaAttributeIndex,
          productType,
          basePrice,
          ...(comparePrice !== undefined ? { comparePrice } : { comparePrice: null }),
          stock: normalizedVariations.some((item) => item.stockStatus === "in_stock") ? 1 : 0,
          stockStatus:
            normalizedVariations.length > 0
              ? normalizedVariations.some((item) => item.stockStatus === "in_stock")
                ? "in_stock"
                : "out_of_stock"
              : normalizeText(product.stockStatus).toLowerCase() === "out_of_stock"
                ? "out_of_stock"
                : "in_stock",
          updatedAt: new Date(),
        },
      },
    );
    productsUpdated += 1;
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        attributesUpdated,
        createdCoreAttributes,
        productsUpdated,
        variableProducts,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Backfill failed:", error.message);
  process.exit(1);
});
