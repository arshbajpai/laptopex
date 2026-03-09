const CART_STORAGE_KEY = "laptopex_cart_v1";
const CART_UPDATED_EVENT = "laptopex-cart-updated";

function isBrowser() {
  return typeof window !== "undefined";
}

function safeParseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeVariationCode(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function normalizeVariationOptions(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const options = [];
  const seen = new Set();
  value.forEach((item) => {
    const code = normalizeVariationCode(item?.code);
    const name = normalizeText(item?.name) || code.replaceAll("_", " ");
    const optionValue = normalizeText(item?.value);
    if (!code || !optionValue || seen.has(code)) {
      return;
    }
    seen.add(code);
    options.push({
      code,
      name,
      value: optionValue,
    });
  });
  return options;
}

function variationKey(selectedVariation) {
  if (!selectedVariation || typeof selectedVariation !== "object") {
    return "";
  }

  const sku = normalizeText(selectedVariation.sku);
  const ram = normalizeText(selectedVariation.ram);
  const storage = normalizeText(selectedVariation.storage);
  const combinationKey = normalizeText(selectedVariation.combinationKey);
  const optionsKey = normalizeVariationOptions(selectedVariation.options)
    .map((item) => `${item.code}:${item.value.toLowerCase()}`)
    .join("|");

  return [
    combinationKey.toLowerCase(),
    sku.toLowerCase(),
    ram.toLowerCase(),
    storage.toLowerCase(),
    optionsKey,
  ].join("||");
}

function normalizeVariation(value) {
  if (!value || typeof value !== "object") {
    return {};
  }

  const options = normalizeVariationOptions(value.options);
  const normalized = {
    sku: normalizeText(value.sku),
    ram: normalizeText(value.ram),
    storage: normalizeText(value.storage),
    combinationKey: normalizeText(value.combinationKey),
    options,
  };

  if (
    !normalized.sku &&
    !normalized.ram &&
    !normalized.storage &&
    !normalized.combinationKey &&
    normalized.options.length === 0
  ) {
    return {};
  }

  return normalized;
}

function normalizeCartItem(item) {
  if (!item || typeof item !== "object") {
    return null;
  }

  const productId = normalizeText(item.productId);
  if (!productId) {
    return null;
  }

  const quantity = Math.max(1, Math.floor(normalizeNumber(item.quantity, 1)));
  const price = Math.max(0, normalizeNumber(item.price, 0));
  const comparePrice = Math.max(0, normalizeNumber(item.comparePrice, 0));
  const maxStockRaw = normalizeNumber(item.maxStock, 0);
  const maxStock = maxStockRaw > 0 ? Math.floor(maxStockRaw) : null;
  const selectedVariation = normalizeVariation(item.selectedVariation);

  return {
    productId,
    slug: normalizeText(item.slug),
    title: normalizeText(item.title),
    image: normalizeText(item.image),
    brand: normalizeText(item.brand),
    quantity: maxStock ? Math.min(quantity, maxStock) : quantity,
    price,
    comparePrice,
    maxStock,
    selectedVariation,
    variationKey: variationKey(selectedVariation),
  };
}

function emitCartUpdated(items) {
  if (!isBrowser()) {
    return;
  }

  const detail = {
    items,
    count: getCartCountFromItems(items),
  };

  window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail }));
}

export function readCartItems() {
  if (!isBrowser()) {
    return [];
  }

  const raw = window.localStorage.getItem(CART_STORAGE_KEY);
  if (!raw) {
    return [];
  }

  const parsed = safeParseJson(raw);
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.map(normalizeCartItem).filter(Boolean);
}

export function writeCartItems(items) {
  if (!isBrowser()) {
    return [];
  }

  const normalized = Array.isArray(items) ? items.map(normalizeCartItem).filter(Boolean) : [];
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(normalized));
  emitCartUpdated(normalized);
  return normalized;
}

export function getCartCountFromItems(items) {
  if (!Array.isArray(items)) {
    return 0;
  }

  return items.reduce((total, item) => total + Math.max(0, normalizeNumber(item.quantity, 0)), 0);
}

export function getCartCount() {
  return getCartCountFromItems(readCartItems());
}

function findMatchingIndex(items, incomingItem) {
  return items.findIndex(
    (item) =>
      item.productId === incomingItem.productId && item.variationKey === incomingItem.variationKey,
  );
}

export function addItemToCart(itemInput) {
  const item = normalizeCartItem(itemInput);
  if (!item) {
    return { success: false, error: "Invalid cart item." };
  }

  const items = readCartItems();
  const existingIndex = findMatchingIndex(items, item);
  const nextItems = [...items];

  if (existingIndex >= 0) {
    const existing = nextItems[existingIndex];
    const combinedQuantity = existing.quantity + item.quantity;
    nextItems[existingIndex] = {
      ...existing,
      ...item,
      quantity: item.maxStock ? Math.min(combinedQuantity, item.maxStock) : combinedQuantity,
    };
  } else {
    nextItems.push(item);
  }

  const saved = writeCartItems(nextItems);
  return {
    success: true,
    items: saved,
    count: getCartCountFromItems(saved),
  };
}

export function updateCartItemQuantity(index, quantity) {
  const items = readCartItems();
  if (index < 0 || index >= items.length) {
    return { success: false, error: "Invalid cart item index." };
  }

  const target = items[index];
  const nextQuantity = Math.max(1, Math.floor(normalizeNumber(quantity, 1)));
  const safeQuantity = target.maxStock ? Math.min(nextQuantity, target.maxStock) : nextQuantity;

  const nextItems = [...items];
  nextItems[index] = { ...target, quantity: safeQuantity };
  const saved = writeCartItems(nextItems);

  return { success: true, items: saved, count: getCartCountFromItems(saved) };
}

export function removeCartItem(index) {
  const items = readCartItems();
  if (index < 0 || index >= items.length) {
    return { success: false, error: "Invalid cart item index." };
  }

  const nextItems = items.filter((_, itemIndex) => itemIndex !== index);
  const saved = writeCartItems(nextItems);
  return { success: true, items: saved, count: getCartCountFromItems(saved) };
}

export function clearCart() {
  if (!isBrowser()) {
    return;
  }
  window.localStorage.removeItem(CART_STORAGE_KEY);
  emitCartUpdated([]);
}

export function getCartUpdatedEventName() {
  return CART_UPDATED_EVENT;
}

