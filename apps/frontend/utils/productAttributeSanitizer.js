const ATTRIBUTE_TYPE_PRODUCT = "product";
const ATTRIBUTE_TYPE_VARIANT = "variant";
const ATTRIBUTE_TYPE_SPECIFICATION = "specification";

const LEGACY_ATTRIBUTE_CODE_ALIAS = {
  screensize: "display_size",
  screen_size: "display_size",
  standing_screen_display_size: "display_size",
  pa_standing_screen_display_size: "display_size",
  storage: "ssd",
};

function normalizeText(value) {
  return String(value || "").trim();
}

function parseMultiValue(value) {
  const normalized = normalizeText(value);
  if (!normalized) {
    return [];
  }

  return Array.from(
    new Set(
      normalized
        .split(/\s*\|\s*|\s*,\s*/g)
        .map((item) => normalizeText(item))
        .filter(Boolean),
    ),
  );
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

function buildDefinitionMap(definitions = [], { allowedAttributeCodes = null } = {}) {
  const map = new Map();
  const allowedSet =
    Array.isArray(allowedAttributeCodes)
      ? new Set(allowedAttributeCodes.map((item) => normalizeCanonicalAttributeCode(item)))
      : null;

  (Array.isArray(definitions) ? definitions : []).forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code || item?.name);
    if (!code || map.has(code)) {
      return;
    }
    if (allowedSet && !allowedSet.has(code)) {
      return;
    }

    const status = normalizeText(item?.status).toLowerCase();
    const isActive = item?.isActive !== false;
    const isDeleted = item?.isDeleted === true;
    if (isDeleted || !isActive || status === "inactive") {
      return;
    }

    map.set(code, {
      id: normalizeText(item?._id),
      code,
      name: normalizeText(item?.name) || code.replaceAll("_", " "),
      attributeType: normalizeText(item?.attributeType).toLowerCase(),
      inputType: normalizeText(item?.inputType).toLowerCase() || "dropdown",
      useInFilter: Boolean(item?.useInFilter),
      useInSchema: Boolean(item?.useInSchema),
    });
  });

  return map;
}

function normalizeProductRows(rows = [], definitionMap) {
  const resultMap = new Map();

  (Array.isArray(rows) ? rows : []).forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code || item?.name);
    const value = normalizeText(item?.value);
    if (!code || !value) {
      return;
    }

    const definition = definitionMap.get(code);
    if (!definition || definition.attributeType !== ATTRIBUTE_TYPE_PRODUCT) {
      return;
    }

    resultMap.set(code, {
      attributeId: definition.id || normalizeText(item?.attributeId) || undefined,
      code: definition.code,
      name: definition.name,
      value,
    });
  });

  return Array.from(resultMap.values());
}

function normalizeSpecificationRows(rows = [], definitionMap) {
  const resultMap = new Map();

  (Array.isArray(rows) ? rows : []).forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code || item?.name);
    const value = normalizeText(item?.value);
    if (!code || !value) {
      return;
    }

    const definition = definitionMap.get(code);
    if (!definition || definition.attributeType !== ATTRIBUTE_TYPE_SPECIFICATION) {
      return;
    }

    resultMap.set(code, {
      attributeId: definition.id || normalizeText(item?.attributeId) || undefined,
      code: definition.code,
      name: definition.name,
      value,
    });
  });

  return Array.from(resultMap.values());
}

function normalizeVariantRows(rows = [], definitionMap) {
  const resultMap = new Map();

  (Array.isArray(rows) ? rows : []).forEach((item) => {
    const code = normalizeCanonicalAttributeCode(item?.code || item?.name);
    if (!code) {
      return;
    }

    const definition = definitionMap.get(code);
    if (!definition || definition.attributeType !== ATTRIBUTE_TYPE_VARIANT) {
      return;
    }

    const values = Array.isArray(item?.values)
      ? item.values.map((entry) => normalizeText(entry)).filter(Boolean)
      : [];

    if (values.length === 0) {
      return;
    }

    resultMap.set(code, {
      attributeId: definition.id || normalizeText(item?.attributeId) || undefined,
      code: definition.code,
      name: definition.name,
      values: Array.from(new Set(values)),
    });
  });

  return Array.from(resultMap.values());
}

function mergeLegacyProductAttributes(productAttributes = [], legacyAttributes = {}, definitionMap) {
  const map = new Map((Array.isArray(productAttributes) ? productAttributes : []).map((item) => [item.code, item]));

  const legacyRows = [
    { code: "processor", value: legacyAttributes?.processor },
    { code: "generation", value: legacyAttributes?.generation },
    { code: "display_size", value: legacyAttributes?.screenSize },
  ];

  legacyRows.forEach((row) => {
    const value = normalizeText(row.value);
    if (!row.code || !value || map.has(row.code)) {
      return;
    }
    const definition = definitionMap?.get(row.code);
    if (!definition || definition.attributeType !== ATTRIBUTE_TYPE_PRODUCT) {
      return;
    }
    map.set(row.code, {
      code: row.code,
      name: definition.name || row.code.replaceAll("_", " "),
      value,
    });
  });

  return Array.from(map.values());
}

function buildFilterAndSchemaIndex({
  productAttributes = [],
  specificationAttributes = [],
  variantAttributes = [],
  definitionMap,
}) {
  const filterMap = new Map();
  const schemaMap = new Map();

  productAttributes.forEach((item) => {
    const definition = definitionMap.get(item.code);
    if (!definition) {
      return;
    }
    if (definition.useInFilter) {
      const values =
        definition.inputType === "multiselect" ? parseMultiValue(item.value) : [item.value];
      filterMap.set(item.code, {
        code: definition.code,
        name: definition.name,
        values,
      });
    }
    schemaMap.set(item.code, {
      attributeId: item.attributeId,
      code: definition.code,
      name: definition.name,
      value: item.value,
    });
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
    schemaMap.set(item.code, {
      attributeId: item.attributeId,
      code: definition.code,
      name: definition.name,
      value: item.values.join(", "),
    });
  });

  specificationAttributes.forEach((item) => {
    const definition = definitionMap.get(item.code);
    if (!definition) {
      return;
    }
    schemaMap.set(item.code, {
      attributeId: item.attributeId,
      code: definition.code,
      name: definition.name,
      value: item.value,
    });
  });

  return {
    filterAttributeIndex: Array.from(filterMap.values()),
    schemaAttributeIndex: Array.from(schemaMap.values()),
  };
}

export function sanitizeDynamicProductAttributes(payload = {}, definitions = [], options = {}) {
  const definitionMap = buildDefinitionMap(definitions, options);

  const hasAnyDynamicInput =
    Array.isArray(payload?.productAttributes) ||
    Array.isArray(payload?.specificationAttributes) ||
    Array.isArray(payload?.variantAttributes) ||
    (payload?.attributes && typeof payload.attributes === "object");

  if (!hasAnyDynamicInput) {
    return {};
  }

  const productAttributes = mergeLegacyProductAttributes(
    normalizeProductRows(payload?.productAttributes, definitionMap),
    payload?.attributes,
    definitionMap,
  );
  const specificationAttributes = normalizeSpecificationRows(
    payload?.specificationAttributes,
    definitionMap,
  );
  const variantAttributes = normalizeVariantRows(payload?.variantAttributes, definitionMap);

  const firstRam = variantAttributes.find((item) => item.code === "ram")?.values?.[0] || "";
  const firstStorage =
    variantAttributes.find((item) => item.code === "ssd" || item.code === "storage")?.values?.[0] ||
    "";
  const productMap = new Map(productAttributes.map((item) => [item.code, item.value]));
  const hasProcessor = definitionMap.get("processor")?.attributeType === ATTRIBUTE_TYPE_PRODUCT;
  const hasGeneration = definitionMap.get("generation")?.attributeType === ATTRIBUTE_TYPE_PRODUCT;
  const hasDisplaySize = definitionMap.get("display_size")?.attributeType === ATTRIBUTE_TYPE_PRODUCT;
  const hasRam = definitionMap.get("ram")?.attributeType === ATTRIBUTE_TYPE_VARIANT;
  const hasSsd = definitionMap.get("ssd")?.attributeType === ATTRIBUTE_TYPE_VARIANT;

  const attributes = {
    processor: hasProcessor ? productMap.get("processor") || "" : "",
    ram: hasRam ? firstRam || normalizeText(payload?.attributes?.ram) : "",
    storage: hasSsd ? firstStorage || normalizeText(payload?.attributes?.storage) : "",
    screenSize: hasDisplaySize
      ? productMap.get("display_size") || normalizeText(payload?.attributes?.screenSize)
      : "",
    generation: hasGeneration ? productMap.get("generation") || "" : "",
  };

  const { filterAttributeIndex, schemaAttributeIndex } = buildFilterAndSchemaIndex({
    productAttributes,
    specificationAttributes,
    variantAttributes,
    definitionMap,
  });

  return {
    productAttributes,
    specificationAttributes,
    variantAttributes,
    filterAttributeIndex,
    schemaAttributeIndex,
    attributes,
  };
}
