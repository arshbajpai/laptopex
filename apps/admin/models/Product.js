import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { SEO_FIELDS } from "../config/model-constants";
import { buildTagSlugs, normalizeTagArray } from "../utils/tagUtils";

const DEFAULT_ABOUT_PRODUCT_FEATURES = [
  { label: "Processor", value: "" },
  { label: "Memory", value: "" },
  { label: "Storage", value: "" },
  { label: "Display", value: "" },
  { label: "Operating System", value: "" },
];
const DEFAULT_PRODUCT_HIGHLIGHT_CARDS = [
  {
    title: "3 Year Warranty",
    image: "/images/product-badges/3-year-warranty.webp",
    description: "",
  },
  {
    title: "Imported Business Laptop",
    image: "/images/product-badges/imported-commercial-laptop.webp",
    description: "",
  },
  {
    title: "20 Days Return / Replacement",
    image: "/images/product-badges/20-days-return-replacement.webp",
    description: "",
  },
];
const DEFAULT_DETAILED_DESCRIPTION_BOXES = [
  {
    label: "Key Features",
    fields: [
      {
        title: "Processor",
        value:
          "The laptop is powered by the Intel Core i7-6300U processor. It has a base speed of 2.40 GHz, which helps with faster processing, even for multiple tasks at once.",
      },
      {
        title: "Memory",
        value:
          "With 8 GB of DDR4 RAM, this laptop runs programs quickly and can handle multitasking without lag. DDR4 RAM is faster than the older DDR3, making the laptop feel smooth and responsive.",
      },
      {
        title: "Storage",
        value:
          "The 256 GB SSD offers fast startup times and quick access to files. You can save your documents, photos, and videos without worrying about storage space.",
      },
      {
        title: "Display",
        value:
          "The 14-inch Full HD screen gives clear and vibrant visuals. Whether you're working on spreadsheets, watching videos, or browsing the internet, the display provides a comfortable view.",
      },
      {
        title: "Graphics",
        value:
          "Powered by Intel HD Graphics, this laptop is suitable for office work, light entertainment, and media streaming.",
      },
      {
        title: "Operating System",
        value:
          "Windows 10 comes pre-installed for smooth performance and access to productivity tools.",
      },
    ],
  },
  {
    label: "Connectivity & Ports",
    fields: [
      { title: "Wi-Fi", value: "It has Wi-Fi 802.11ac for fast and stable internet." },
      { title: "Bluetooth", value: "Connect to devices like wireless headphones with Bluetooth 4.1." },
      {
        title: "USB Ports",
        value:
          "Multiple USB 3.0 ports for quick data transfer, plus USB Type-C for modern connectivity.",
      },
      { title: "HDMI Output", value: "Connect your laptop to TV, projector, or monitor with HDMI port." },
      { title: "Ethernet", value: "Use the Ethernet port for fast wired network connections." },
      { title: "Audio", value: "The stereo speakers and audio jack provide clear sound for meetings and media." },
    ],
  },
  {
    label: "Additional Features",
    fields: [
      { title: "Webcam", value: "720p HD webcam for video calls and online meetings." },
      { title: "Keyboard", value: "The keyboard has soft lighting, making it easy to type in low light." },
      { title: "Security", value: "Advanced security with optional Smart Card Reader and lock protection." },
    ],
  },
  {
    label: "Why Choose the Refurbished Dell Latitude E7470?",
    fields: [
      {
        title: "3 Year Warranty",
        value:
          "Enjoy 3 years of warranty, so you can be confident that your laptop is protected.",
      },
      {
        title: "20 Days Return Policy",
        value:
          "If you're not satisfied, you can return or replacement policy for hassle-free shopping experience.",
      },
      {
        title: "India Wide Service Centers",
        value:
          "Get support at any of our service centers across India.",
      },
    ],
  },
];

const variationSchema = new mongoose.Schema(
  {
    combinationKey: { type: String, trim: true, default: "" },
    options: {
      type: [
        new mongoose.Schema(
          {
            code: { type: String, trim: true, default: "" },
            name: { type: String, trim: true, default: "" },
            value: { type: String, trim: true, default: "" },
          },
          { _id: false, strict: true },
        ),
      ],
      default: [],
    },
    ram: { type: String, trim: true, default: "" },
    storage: { type: String, trim: true, default: "" },
    price: { type: Number, required: true, min: 0 },
    comparePrice: { type: Number, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
    stockStatus: {
      type: String,
      enum: ["in_stock", "out_of_stock"],
      default: "in_stock",
    },
    sku: { type: String, trim: true, default: "" },
    seo: SEO_FIELDS,
  },
  {
    _id: false,
    strict: true,
  },
);

const productAttributeValueSchema = new mongoose.Schema(
  {
    attributeId: { type: mongoose.Schema.Types.ObjectId, ref: "Attribute", default: null },
    code: { type: String, trim: true, default: "" },
    name: { type: String, trim: true, default: "" },
    value: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const variantAttributeSelectionSchema = new mongoose.Schema(
  {
    attributeId: { type: mongoose.Schema.Types.ObjectId, ref: "Attribute", default: null },
    code: { type: String, trim: true, default: "" },
    name: { type: String, trim: true, default: "" },
    values: { type: [String], default: [] },
  },
  { _id: false, strict: true },
);

const filterAttributeIndexSchema = new mongoose.Schema(
  {
    code: { type: String, trim: true, default: "", index: true },
    name: { type: String, trim: true, default: "" },
    values: { type: [String], default: [] },
  },
  { _id: false, strict: true },
);

const productImageSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, default: "" },
    key: { type: String, trim: true, default: "" },
    alt: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    shortDescription: { type: String, default: "" },
    priceSeoDescription: {
      showOnProductPage: { type: Boolean, default: false },
      content: { type: String, trim: true, default: "" },
    },
    usp: {
      showOnProductPage: { type: Boolean, default: true },
      title: {
        type: String,
        trim: true,
        default: "Reliable Services, Satisfaction Guaranteed!",
      },
      services: {
        type: [String],
        default: [
          "1 Year Warranty",
          "20 Days Return or Replacement",
          "Pay After Delivery",
          "All Over India Service Centers",
        ],
      },
    },
    otherProductLink: {
      showOnProductPage: { type: Boolean, default: true },
      title: {
        type: String,
        trim: true,
        default: "Explore the Other Price Options for",
      },
      text: { type: String, trim: true, default: "" },
      url: { type: String, trim: true, default: "" },
    },
    aboutProduct: {
      showOnProductPage: { type: Boolean, default: true },
      title: { type: String, trim: true, default: "About This Item" },
      features: {
        type: [
          new mongoose.Schema(
            {
              label: { type: String, trim: true, default: "" },
              value: { type: String, trim: true, default: "" },
            },
            { _id: false, strict: true },
          ),
        ],
        default: DEFAULT_ABOUT_PRODUCT_FEATURES,
      },
    },
    productHighlights: {
      showOnProductPage: { type: Boolean, default: true },
      title: { type: String, trim: true, default: "Product Highlights" },
      cards: {
        type: [
          new mongoose.Schema(
            {
              title: { type: String, trim: true, default: "" },
              image: { type: String, trim: true, default: "" },
              description: { type: String, trim: true, default: "" },
            },
            { _id: false, strict: true },
          ),
        ],
        default: DEFAULT_PRODUCT_HIGHLIGHT_CARDS,
      },
    },
    detailedDescription: {
      showOnProductPage: { type: Boolean, default: true },
      title: { type: String, trim: true, default: "Detailed Description" },
      introTitle: {
        type: String,
        trim: true,
        default: "Refurbished Dell Latitude E7470 i7 (8 GB DDR4 RAM/256 GB SSD/14\" FHD)",
      },
      introDescription: {
        type: String,
        trim: true,
        default:
          "The Refurbished Dell Latitude E7470 is a powerful laptop designed for everyday work, business tasks, and more. It combines fast performance with a sleek design and offers great value for anyone looking for a reliable laptop. Equipped with an Intel Core i7 processor, 8 GB of DDR4 RAM, and a 256 GB SSD, this laptop can handle your daily tasks with ease.",
      },
      boxes: {
        type: [
          new mongoose.Schema(
            {
              label: { type: String, trim: true, default: "" },
              fields: {
                type: [
                  new mongoose.Schema(
                    {
                      title: { type: String, trim: true, default: "" },
                      value: { type: String, trim: true, default: "" },
                    },
                    { _id: false, strict: true },
                  ),
                ],
                default: [],
              },
            },
            { _id: false, strict: true },
          ),
        ],
        default: DEFAULT_DETAILED_DESCRIPTION_BOXES,
      },
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    categoryIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
      default: [],
      index: true,
    },
    attributeSetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AttributeSet",
      default: null,
      index: true,
    },
    attributes: {
      processor: { type: String, trim: true, default: "" },
      ram: { type: String, trim: true, default: "" },
      storage: { type: String, trim: true, default: "" },
      screenSize: { type: String, trim: true, default: "" },
      generation: { type: String, trim: true, default: "" },
    },
    productAttributes: { type: [productAttributeValueSchema], default: [] },
    specificationAttributes: { type: [productAttributeValueSchema], default: [] },
    variantAttributes: { type: [variantAttributeSelectionSchema], default: [] },
    filterAttributeIndex: { type: [filterAttributeIndexSchema], default: [] },
    schemaAttributeIndex: { type: [productAttributeValueSchema], default: [] },
    variations: { type: [variationSchema], default: [] },
    productType: {
      type: String,
      enum: ["simple", "variable"],
      default: "simple",
      index: true,
    },
    sku: { type: String, trim: true, default: "", index: true },
    basePrice: { type: Number, required: true, min: 0 },
    comparePrice: { type: Number, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
    stockStatus: {
      type: String,
      enum: ["in_stock", "out_of_stock"],
      default: "in_stock",
      index: true,
    },
    images: { type: [String], default: [] },
    imageAssets: { type: [productImageSchema], default: [] },
    featured: { type: Boolean, default: false, index: true },
    bestSeller: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    tags: { type: [String], default: [], index: true },
    tagSlugs: { type: [String], default: [], index: true },
    source: {
      platform: { type: String, trim: true, default: "manual" },
      wpProductId: { type: Number },
      wpParentProductId: { type: Number },
      wpType: { type: String, trim: true, default: "" },
    },
    seo: SEO_FIELDS,
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueProductSlug(model, title, excludeId = null) {
  const baseSlug = slugify(title) || "product";
  let candidate = baseSlug;
  let counter = 1;

  while (
    await model.exists({
      slug: candidate,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
  ) {
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }

  return candidate;
}

function normalizeSkuInput(value) {
  return String(value || "")
    .trim()
    .replace(/-\d+$/, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .toUpperCase();
}

function buildFallbackProductSku(source) {
  const token = normalizeSkuInput(source);
  if (!token) {
    return "LAPTOPEX-PRODUCT";
  }
  return token;
}

function buildVariationDescriptor(options, ram, storage) {
  const optionValues = Array.isArray(options)
    ? options.map((item) => String(item?.value || "").trim()).filter(Boolean)
    : [];
  if (optionValues.length > 0) {
    return optionValues.join(" / ");
  }

  const fallback = [String(ram || "").trim(), String(storage || "").trim()].filter(Boolean);
  return fallback.join(" / ");
}

function buildVariationSku(productSku, options, ram, storage, index) {
  const optionTokens = Array.isArray(options)
    ? options
        .map((item) => {
          const codeToken = normalizeSkuInput(item?.code);
          const valueToken = normalizeSkuInput(item?.value);
          if (!valueToken) {
            return "";
          }
          return codeToken ? `${codeToken}-${valueToken}` : valueToken;
        })
        .filter(Boolean)
    : [];

  if (optionTokens.length === 0) {
    const fallbackToken = normalizeSkuInput(`${ram || ""}-${storage || ""}`) || `VAR-${index + 1}`;
    return `${productSku}-${fallbackToken}`;
  }

  return `${productSku}-${optionTokens.join("-")}`;
}

function buildVariationSeoDefaults(productTitle, descriptor) {
  const cleanTitle = String(productTitle || "").trim();
  const cleanDescriptor = String(descriptor || "").trim();

  const metaTitle = cleanDescriptor ? `${cleanTitle} - ${cleanDescriptor}` : cleanTitle;
  const metaDescription = cleanDescriptor
    ? `Buy ${cleanTitle} (${cleanDescriptor}) from LaptopEx with warranty support and pan-India service.`
    : `Buy ${cleanTitle} from LaptopEx with warranty support and pan-India service.`;

  return {
    metaTitle,
    metaDescription,
    canonical: "",
    index: true,
  };
}

productSchema.pre("validate", async function productPreValidate() {
  if (!this.title) {
    return;
  }

  if (this.isNew) {
    const seed = this.slug || this.title;
    this.slug = await getUniqueProductSlug(this.constructor, seed, this._id);
    return;
  }

  if (this.isModified("slug")) {
    this.slug = await getUniqueProductSlug(this.constructor, this.slug || this.title, this._id);
    return;
  }

  if (!this.slug) {
    this.slug = await getUniqueProductSlug(this.constructor, this.title, this._id);
  }

  this.sku =
    normalizeSkuInput(this.sku) || buildFallbackProductSku(this.slug || this.title);

  const nextCategoryIds = Array.isArray(this.categoryIds)
    ? this.categoryIds
        .map((item) => String(item || "").trim())
        .filter(Boolean)
    : [];
  if (nextCategoryIds.length === 0 && this.categoryId) {
    nextCategoryIds.push(String(this.categoryId));
  }
  this.categoryIds = Array.from(new Set(nextCategoryIds)).map(
    (id) => new mongoose.Types.ObjectId(id),
  );
  if (this.categoryIds.length > 0) {
    this.categoryId = this.categoryIds[0];
  }

  if (!Array.isArray(this.productAttributes)) {
    this.productAttributes = [];
  }
  if (!Array.isArray(this.specificationAttributes)) {
    this.specificationAttributes = [];
  }
  if (!Array.isArray(this.variations)) {
    this.variations = [];
  }
  if (!Array.isArray(this.variantAttributes)) {
    this.variantAttributes = [];
  }

  this.productAttributes = this.productAttributes
    .map((item) => ({
      attributeId: item?.attributeId || null,
      code: String(item?.code || "").trim(),
      name: String(item?.name || "").trim(),
      value: String(item?.value || "").trim(),
    }))
    .filter((item) => item.code && item.value);

  this.specificationAttributes = this.specificationAttributes
    .map((item) => ({
      attributeId: item?.attributeId || null,
      code: String(item?.code || "").trim(),
      name: String(item?.name || "").trim(),
      value: String(item?.value || "").trim(),
    }))
    .filter((item) => item.code && item.value);

  this.variantAttributes = this.variantAttributes
    .map((item) => ({
      attributeId: item?.attributeId || null,
      code: String(item?.code || "").trim(),
      name: String(item?.name || "").trim(),
      values: Array.isArray(item?.values)
        ? item.values.map((value) => String(value || "").trim()).filter(Boolean)
        : [],
    }))
    .filter((item) => item.code && item.values.length > 0);

  this.tags = normalizeTagArray(this.tags);
  this.tagSlugs = buildTagSlugs(this.tags);

  const usedVariationSkus = new Set();
  this.variations = this.variations.map((item, index) => {
    const options = Array.isArray(item?.options)
      ? item.options
          .map((option) => ({
            code: String(option?.code || "").trim(),
            name: String(option?.name || "").trim(),
            value: String(option?.value || "").trim(),
          }))
          .filter((option) => option.code && option.value)
      : [];

    const optionMap = new Map(options.map((option) => [option.code, option.value]));
    const ram = String(item?.ram || optionMap.get("ram") || "").trim();
    const storage = String(item?.storage || optionMap.get("storage") || optionMap.get("ssd") || "").trim();
    const combinationKey =
      String(item?.combinationKey || "").trim() ||
      options.map((option) => `${option.code}:${option.value}`).join("|");

    const currentSku = normalizeSkuInput(item?.sku);
    const baseVariationSku =
      currentSku || buildVariationSku(this.sku, options, ram, storage, index);
    let variationSku = baseVariationSku;
    let dedupeCounter = 2;
    while (usedVariationSkus.has(variationSku)) {
      variationSku = `${baseVariationSku}-V${dedupeCounter}`;
      dedupeCounter += 1;
    }
    usedVariationSkus.add(variationSku);

    const descriptor = buildVariationDescriptor(options, ram, storage);
    const seoDefaults = buildVariationSeoDefaults(this.title, descriptor);
    const currentSeo =
      item?.seo && typeof item.seo === "object" ? item.seo : {};
    const normalizedSeo = {
      metaTitle: String(currentSeo.metaTitle || "").trim() || seoDefaults.metaTitle,
      metaDescription:
        String(currentSeo.metaDescription || "").trim() || seoDefaults.metaDescription,
      canonical: String(currentSeo.canonical || "").trim(),
      index: currentSeo.index !== false,
    };

    return {
      ...item,
      combinationKey,
      options,
      ram,
      storage,
      sku: variationSku,
      seo: normalizedSeo,
    };
  });

  const normalizedImageAssets = Array.isArray(this.imageAssets)
    ? this.imageAssets
        .map((item) => ({
          url: String(item?.url || "").trim(),
          key: String(item?.key || "").trim(),
          alt: String(item?.alt || "").trim(),
        }))
        .filter((item) => item.url)
    : [];
  const normalizedImagesFromAssets = normalizedImageAssets.map((item) => item.url);
  const normalizedImages =
    Array.isArray(this.images) && this.images.length > 0
      ? this.images.map((item) => String(item || "").trim()).filter(Boolean)
      : [];
  const dedupedImages = Array.from(
    new Set(
      (normalizedImages.length > 0 ? normalizedImages : normalizedImagesFromAssets).filter(Boolean),
    ),
  );

  this.images = dedupedImages;
  this.imageAssets =
    normalizedImageAssets.length > 0
      ? normalizedImageAssets.filter((item, index) => dedupedImages.includes(item.url) && normalizedImageAssets.findIndex((row) => row.url === item.url) === index)
      : dedupedImages.map((url) => ({ url, key: "", alt: "" }));
});

productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ "source.wpProductId": 1 }, { unique: true, sparse: true });
productSchema.index({ isDeleted: 1, createdAt: -1 });
productSchema.index({ categoryId: 1, featured: 1 });
productSchema.index({ categoryIds: 1, featured: 1 });
productSchema.index({ "filterAttributeIndex.code": 1, "filterAttributeIndex.values": 1 });
productSchema.index({ tagSlugs: 1, featured: 1 });

function shouldRebuildProductModel(model) {
  if (!model?.schema) {
    return true;
  }

  return Boolean(model.schema.path("description"));
}

let ProductModel = mongoose.models.Product;

// In local dev, Next hot reload can keep an older compiled model alive.
// Rebuild when removed legacy fields like `description` are still present.
if (shouldRebuildProductModel(ProductModel)) {
  if (mongoose.models.Product) {
    delete mongoose.models.Product;
  }
  if (mongoose.connection?.models?.Product) {
    delete mongoose.connection.models.Product;
  }
  ProductModel = mongoose.model("Product", productSchema);
}

export default ProductModel;
