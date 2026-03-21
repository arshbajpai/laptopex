/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { MongoClient, ObjectId } = require("mongodb");

const KEEP_ATTRIBUTE_CODES = [
  "processor",
  "generation",
  "display_size",
  "condition",
  "warranty",
  "operating_system",
  "ram",
  "ssd",
  "wifi",
  "bluetooth",
  "usb_ports",
  "graphics",
  "battery",
  "webcam",
  "keyboard",
  "ethernet",
  "hdmi",
];

const LEGACY_ATTRIBUTE_CODE_ALIAS = {
  screensize: "display_size",
  screen_size: "display_size",
  standing_screen_display_size: "display_size",
  pa_standing_screen_display_size: "display_size",
  storage: "ssd",
};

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

function normalizeAttributeCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function normalizeCanonicalAttributeCode(value) {
  const normalized = normalizeAttributeCode(value);
  if (!normalized) {
    return "";
  }
  return LEGACY_ATTRIBUTE_CODE_ALIAS[normalized] || normalized;
}

function buildDefinitionMap(attributeDocs = []) {
  const map = new Map();
  attributeDocs.forEach((doc) => {
    const code = normalizeCanonicalAttributeCode(doc?.code);
    if (!code || map.has(code)) {
      return;
    }
    map.set(code, {
      id: doc?._id ? String(doc._id) : "",
      code,
      name: normalizeText(doc?.name) || code.replaceAll("_", " "),
      attributeType: normalizeText(doc?.attributeType).toLowerCase(),
      useInFilter: Boolean(doc?.useInFilter),
      useInSchema: Boolean(doc?.useInSchema),
    });
  });
  return map;
}

function toProductRow(item, definition) {
  const value = normalizeText(item?.value);
  if (!value) {
    return null;
  }
  return {
    attributeId: definition.id ? new ObjectId(definition.id) : undefined,
    code: definition.code,
    name: definition.name,
    value,
  };
}

function toVariantRow(item, definition) {
  const values = Array.isArray(item?.values)
    ? item.values.map((entry) => normalizeText(entry)).filter(Boolean)
    : [];
  if (values.length === 0) {
    return null;
  }
  return {
    attributeId: definition.id ? new ObjectId(definition.id) : undefined,
    code: definition.code,
    name: definition.name,
    values: Array.from(new Set(values)),
  };
}

function sanitizeDynamicAttributes(product, definitionMap) {
  const productRowsMap = new Map();
  const specRowsMap = new Map();
  const variantRowsMap = new Map();

  const pushProduct = (row) => {
    const code = normalizeCanonicalAttributeCode(row?.code || row?.name);
    const definition = definitionMap.get(code);
    if (!definition || definition.attributeType !== "product") {
      return;
    }
    const normalized = toProductRow(row, definition);
    if (!normalized) {
      return;
    }
    productRowsMap.set(definition.code, normalized);
  };

  const pushSpec = (row) => {
    const code = normalizeCanonicalAttributeCode(row?.code || row?.name);
    const definition = definitionMap.get(code);
    if (!definition || definition.attributeType !== "specification") {
      return;
    }
    const normalized = toProductRow(row, definition);
    if (!normalized) {
      return;
    }
    specRowsMap.set(definition.code, normalized);
  };

  const pushVariant = (row) => {
    const code = normalizeCanonicalAttributeCode(row?.code || row?.name);
    const definition = definitionMap.get(code);
    if (!definition || definition.attributeType !== "variant") {
      return;
    }
    const normalized = toVariantRow(row, definition);
    if (!normalized) {
      return;
    }
    variantRowsMap.set(definition.code, normalized);
  };

  (Array.isArray(product?.productAttributes) ? product.productAttributes : []).forEach(pushProduct);
  (Array.isArray(product?.specificationAttributes) ? product.specificationAttributes : []).forEach(pushSpec);
  (Array.isArray(product?.variantAttributes) ? product.variantAttributes : []).forEach(pushVariant);

  const legacyAttributes =
    product?.attributes && typeof product.attributes === "object" ? product.attributes : {};
  [
    { code: "processor", value: legacyAttributes.processor },
    { code: "generation", value: legacyAttributes.generation },
    { code: "display_size", value: legacyAttributes.screenSize },
  ]
    .filter((item) => normalizeText(item.value))
    .forEach((item) => pushProduct(item));

  if (variantRowsMap.size === 0 && Array.isArray(product?.variations)) {
    const derivedVariantMap = new Map();
    product.variations.forEach((variation) => {
      const options = Array.isArray(variation?.options) ? variation.options : [];
      options.forEach((option) => {
        const code = normalizeCanonicalAttributeCode(option?.code);
        const definition = definitionMap.get(code);
        if (!definition || definition.attributeType !== "variant") {
          return;
        }
        const value = normalizeText(option?.value);
        if (!value) {
          return;
        }
        const existing = derivedVariantMap.get(code) || {
          code,
          name: definition.name,
          values: [],
        };
        if (!existing.values.includes(value)) {
          existing.values.push(value);
        }
        derivedVariantMap.set(code, existing);
      });

      const ramValue = normalizeText(variation?.ram);
      if (ramValue) {
        const code = "ram";
        const definition = definitionMap.get(code);
        if (definition?.attributeType === "variant") {
          const existing = derivedVariantMap.get(code) || {
            code,
            name: definition.name,
            values: [],
          };
          if (!existing.values.includes(ramValue)) {
            existing.values.push(ramValue);
          }
          derivedVariantMap.set(code, existing);
        }
      }

      const storageValue = normalizeText(variation?.storage);
      if (storageValue) {
        const code = "ssd";
        const definition = definitionMap.get(code);
        if (definition?.attributeType === "variant") {
          const existing = derivedVariantMap.get(code) || {
            code,
            name: definition.name,
            values: [],
          };
          if (!existing.values.includes(storageValue)) {
            existing.values.push(storageValue);
          }
          derivedVariantMap.set(code, existing);
        }
      }
    });

    derivedVariantMap.forEach((row, code) => {
      const definition = definitionMap.get(code);
      const normalized = toVariantRow(row, definition);
      if (!normalized) {
        return;
      }
      variantRowsMap.set(code, normalized);
    });
  }

  const productAttributes = Array.from(productRowsMap.values());
  const specificationAttributes = Array.from(specRowsMap.values());
  const variantAttributes = Array.from(variantRowsMap.values());

  const filterMap = new Map();
  const schemaMap = new Map();

  productAttributes.forEach((item) => {
    const definition = definitionMap.get(item.code);
    if (!definition) {
      return;
    }
    if (definition.useInFilter) {
      filterMap.set(item.code, {
        code: definition.code,
        name: definition.name,
        values: [item.value],
      });
    }
    if (definition.useInSchema) {
      schemaMap.set(item.code, {
        attributeId: item.attributeId,
        code: definition.code,
        name: definition.name,
        value: item.value,
      });
    }
  });

  variantAttributes.forEach((item) => {
    const definition = definitionMap.get(item.code);
    if (!definition) {
      return;
    }
    if (definition.useInFilter) {
      filterMap.set(item.code, {
        code: definition.code,
        name: definition.name,
        values: item.values,
      });
    }
    if (definition.useInSchema) {
      schemaMap.set(item.code, {
        attributeId: item.attributeId,
        code: definition.code,
        name: definition.name,
        value: item.values.join(", "),
      });
    }
  });

  specificationAttributes.forEach((item) => {
    const definition = definitionMap.get(item.code);
    if (!definition?.useInSchema) {
      return;
    }
    schemaMap.set(item.code, {
      attributeId: item.attributeId,
      code: definition.code,
      name: definition.name,
      value: item.value,
    });
  });

  const firstRam = variantAttributes.find((item) => item.code === "ram")?.values?.[0] || "";
  const firstStorage = variantAttributes.find((item) => item.code === "ssd")?.values?.[0] || "";
  const productValueMap = new Map(productAttributes.map((item) => [item.code, item.value]));

  const attributes = {
    processor: productValueMap.get("processor") || "",
    ram: firstRam || normalizeText(legacyAttributes.ram),
    storage: firstStorage || normalizeText(legacyAttributes.storage),
    screenSize: productValueMap.get("display_size") || normalizeText(legacyAttributes.screenSize),
    generation: productValueMap.get("generation") || "",
  };

  return {
    productAttributes,
    specificationAttributes,
    variantAttributes,
    filterAttributeIndex: Array.from(filterMap.values()),
    schemaAttributeIndex: Array.from(schemaMap.values()),
    attributes,
  };
}

function shallowStableSerialize(value) {
  return JSON.stringify(value ?? null);
}

async function run() {
  const projectRoot = process.cwd();
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  const mongoUri = env.MONGODB_URI || "";
  const dbName = env.MONGODB_DB || "laptopex";
  if (!mongoUri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const client = new MongoClient(mongoUri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();
  const db = client.db(dbName);
  const now = new Date();

  const attributesCollection = db.collection("attributes");
  const productsCollection = db.collection("products");

  const deactivateResult = await attributesCollection.updateMany(
    {
      isDeleted: { $ne: true },
      code: { $nin: KEEP_ATTRIBUTE_CODES },
    },
    {
      $set: {
        status: "inactive",
        isActive: false,
        isDeleted: true,
        updatedAt: now,
      },
    },
  );

  await attributesCollection.updateMany(
    {
      code: { $in: KEEP_ATTRIBUTE_CODES },
    },
    {
      $set: {
        status: "active",
        isActive: true,
        isDeleted: false,
        updatedAt: now,
      },
    },
  );

  const activeAttributes = await attributesCollection
    .find({
      code: { $in: KEEP_ATTRIBUTE_CODES },
      isDeleted: false,
      status: "active",
      isActive: true,
    })
    .project({
      _id: 1,
      code: 1,
      name: 1,
      attributeType: 1,
      useInFilter: 1,
      useInSchema: 1,
    })
    .toArray();

  const definitionMap = buildDefinitionMap(activeAttributes);
  let scanned = 0;
  let updated = 0;

  const cursor = productsCollection.find(
    { isDeleted: { $ne: true } },
    {
      projection: {
        _id: 1,
        attributes: 1,
        productAttributes: 1,
        specificationAttributes: 1,
        variantAttributes: 1,
        filterAttributeIndex: 1,
        schemaAttributeIndex: 1,
        variations: 1,
      },
    },
  );

  while (await cursor.hasNext()) {
    const product = await cursor.next();
    scanned += 1;

    const sanitized = sanitizeDynamicAttributes(product, definitionMap);

    const beforeSignature = shallowStableSerialize({
      attributes: product.attributes || {},
      productAttributes: product.productAttributes || [],
      specificationAttributes: product.specificationAttributes || [],
      variantAttributes: product.variantAttributes || [],
      filterAttributeIndex: product.filterAttributeIndex || [],
      schemaAttributeIndex: product.schemaAttributeIndex || [],
    });
    const afterSignature = shallowStableSerialize(sanitized);

    if (beforeSignature === afterSignature) {
      continue;
    }

    await productsCollection.updateOne(
      { _id: product._id },
      {
        $set: {
          attributes: sanitized.attributes,
          productAttributes: sanitized.productAttributes,
          specificationAttributes: sanitized.specificationAttributes,
          variantAttributes: sanitized.variantAttributes,
          filterAttributeIndex: sanitized.filterAttributeIndex,
          schemaAttributeIndex: sanitized.schemaAttributeIndex,
          updatedAt: now,
        },
      },
    );
    updated += 1;
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        keepCodes: KEEP_ATTRIBUTE_CODES.length,
        deactivatedAttributes: deactivateResult.modifiedCount || 0,
        scannedProducts: scanned,
        updatedProducts: updated,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("cleanup-legacy-attributes failed:", error.message);
  process.exit(1);
});
