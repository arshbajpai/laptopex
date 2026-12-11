// A listing counts once per collection. Retain the exact matching configuration for checkout.
export const bands = [20000, 25000, 30000, 35000, 40000, 50000];
export const money = (value) => "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const range = (low) => {
  const high = bands[bands.indexOf(low) + 1];
  return high ? money(low) + " – " + money(high - 1) : money(low) + "+";
};
export const budgetOf = (price) => bands.filter((n) => price >= n).at(-1);
export const attrs = {
  processor: "Processor",
  ram: "RAM",
  storage: "Storage",
  screen: "Screen size",
  brand: "Brand",
};
export const purposes = {
  student: "Students and education",
  office: "Office work",
  business: "Business and professionals",
  coding: "Coding and programming",
  creative: "Designing and creative work",
  gaming: "Gaming",
  everyday: "Everyday use",
};
export const unique = (list, key) =>
  [...new Set(list.map((p) => p[key]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
const inStock = (item) => item.stockStatus === "in_stock" && Number(item.stock) > 0;

export function listing(product) {
  if (
    !product?.isActive ||
    product.isDeleted ||
    !inStock(product) ||
    !product.slug ||
    !product.images?.[0]
  )
    return null;
  const details = { ...product.attributes };
  for (const a of [...(product.productAttributes || []), ...(product.specificationAttributes || [])])
    if (a.value) details[a.code] = a.value;
  const screen = details.display_size || details.screenSize;
  const processor = details.processor;
  const title = product.title;
  const model = title
    .split("(")[0]
    .replace(/^(second[ -]hand|refurbished|used|pre[ -]owned)\s+/i, "")
    .trim();
  const brand =
    product.brand ||
    details.brand ||
    model.match(/\b(Dell|HP|Lenovo|Acer|Asus|Apple|MSI|Microsoft|Samsung|Toshiba|Fujitsu)\b/i)?.[0];
  if (!screen || !processor || !brand || /\b(desktop|monitor|tablet|printer|all.in.one)\b/i.test(model))
    return null;
  const variants = product.variations?.length
    ? product.variations
    : product.productType === "variable"
      ? []
      : [{ ...product, price: product.basePrice, ram: details.ram, storage: details.storage }];
  const offers = variants
    .filter((v) => inStock(v) && Number.isFinite(v.price) && v.price >= bands[0])
    .map((v) => {
      const options = (v.options || []).map(({ code, name, value }) => ({ code, name, value }));
      const ram = v.ram || options.find((o) => o.code === "ram")?.value || "";
      const storage = v.storage || options.find((o) => ["storage", "ssd"].includes(o.code))?.value || "";
      const key = v.combinationKey || options.map((o) => o.code + ":" + o.value).join("|");
      return {
        price: v.price,
        ram,
        storage,
        comparePrice: v.comparePrice > v.price ? v.comparePrice : 0,
        stock: Math.min(v.stock, product.stock),
        key: String(product._id) + ":" + (key || v.sku || "base"),
        variation: product.variations?.length
          ? { sku: v.sku || "", combinationKey: key, options, ram, storage }
          : null,
      };
    })
    .sort((a, b) => a.price - b.price);
  if (!offers.length) return null;
  return {
    id: String(product._id),
    slug: product.slug,
    model,
    title,
    brand,
    images: product.images.slice(0, 5),
    processor,
    screen,
    generation: details.generation || "",
    graphics: details.graphics || "",
    battery: details.battery || "",
    warranty: details.warranty || product.warranty || "",
    condition: details.condition || "",
    featured: Boolean(product.featured),
    bestSeller: Boolean(product.bestSeller),
    offers,
  };
}
export function suitable(item, use) {
  if (!use) return true;
  const ram = parseInt(item.ram, 10),
    gen = parseInt(item.generation, 10);
  if (!(ram >= 8) || !/ssd|nvme/i.test(item.storage)) return false;
  const mid = /\bi[579]\b|ryzen [579]|core ultra [579]|\bM[1-9]\b/i.test(item.processor);
  const modern = mid && (gen >= 10 || /\bM[1-9]\b|core ultra/i.test(item.processor));
  const discrete = /\b(?:rtx|gtx|radeon rx)\s*\d/i.test(item.graphics);
  switch (use) {
    case "student":
    case "everyday":
      return true;
    case "office":
      return mid;
    case "business":
      return mid && gen >= 8 && ram >= 16;
    case "coding":
      return modern && ram >= 16;
    case "creative":
      return modern && ram >= 16 && (/iris xe/i.test(item.graphics) || discrete);
    case "gaming":
      return modern && ram >= 16 && discrete;
    case "performance":
      return modern && ram >= 16 && /i7|i9|ryzen [79]/i.test(item.processor);
    default:
      return false;
  }
}
export function configurations(products) {
  return products.flatMap(({ offers, ...p }) => offers.map((o) => ({ ...p, ...o })));
}
export function matches(p, { budget, use, ...specs } = {}) {
  return (
    (!budget || budgetOf(p.price) === budget) &&
    suitable(p, use) &&
    Object.entries(specs).every(([key, value]) => !value || value === p[key])
  );
}
export function models(items) {
  const cheapest = new Map();
  for (const p of items)
    if (!cheapest.has(p.id) || cheapest.get(p.id).price > p.price) cheapest.set(p.id, p);
  return Array.from(cheapest.values());
}
export const identify = (p) =>
  [p.model, p.ram, p.storage, p.warranty, money(p.price)].filter(Boolean).join(" · ");
export const detailUrl = (p) =>
  "/product/" +
  encodeURIComponent(p.slug) +
  "/" +
  (p.variation?.combinationKey ? "#lp-config=" + encodeURIComponent(p.variation.combinationKey) : "");
