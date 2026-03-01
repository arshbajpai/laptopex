import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { SEO_FIELDS } from "../config/model-constants";

const variationSchema = new mongoose.Schema(
  {
    ram: { type: String, trim: true, default: "" },
    storage: { type: String, trim: true, default: "" },
    price: { type: Number, required: true, min: 0 },
    comparePrice: { type: Number, min: 0 },
    stock: { type: Number, required: true, min: 0 },
    sku: { type: String, trim: true, default: "" },
  },
  {
    _id: false,
    strict: true,
  },
);

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
    shortDescription: { type: String, default: "" },
    description: { type: String, default: "" },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    brand: { type: String, trim: true, default: "", index: true },
    attributes: {
      processor: { type: String, trim: true, default: "" },
      ram: { type: String, trim: true, default: "" },
      storage: { type: String, trim: true, default: "" },
      screenSize: { type: String, trim: true, default: "" },
      generation: { type: String, trim: true, default: "" },
    },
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
    featured: { type: Boolean, default: false, index: true },
    bestSeller: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    tags: { type: [String], default: [], index: true },
    source: {
      platform: { type: String, trim: true, default: "manual" },
      wpProductId: { type: Number, index: true },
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

productSchema.pre("validate", async function productPreValidate() {
  if (!this.title) {
    return;
  }

  const slugSeed = this.isModified("slug") && this.slug ? this.slug : this.title;
  const shouldRefreshSlug =
    this.isNew || this.isModified("title") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueProductSlug(this.constructor, slugSeed, this._id);
  }
});

productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ "source.wpProductId": 1 }, { unique: true, sparse: true });
productSchema.index({ isDeleted: 1, createdAt: -1 });
productSchema.index({ categoryId: 1, featured: 1 });
productSchema.index({ categoryId: 1, brand: 1 });

export default mongoose.models.Product || mongoose.model("Product", productSchema);
