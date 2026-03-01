import mongoose from "mongoose";
import slugify from "../utils/slugify";

const productEntrySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    priority: { type: Number, default: 0, min: 0 },
    addedAt: { type: Date, default: Date.now },
  },
  {
    _id: false,
    strict: true,
  },
);

const productDataSetSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
    products: { type: [productEntrySchema], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueDataSetSlug(model, input, excludeId = null) {
  const baseSlug = slugify(input) || "product-data-set";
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

productDataSetSchema.pre("validate", async function productDataSetPreValidate() {
  if (!this.name) {
    return;
  }

  const slugSeed = this.isModified("slug") && this.slug ? this.slug : this.name;
  const shouldRefreshSlug =
    this.isNew || this.isModified("name") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueDataSetSlug(this.constructor, slugSeed, this._id);
  }

  if (!Array.isArray(this.products)) {
    this.products = [];
    return;
  }

  const seen = new Map();
  for (const item of this.products) {
    const productId = item?.productId ? String(item.productId) : "";
    if (!productId) {
      continue;
    }

    seen.set(productId, {
      productId: item.productId,
      priority: Number.isFinite(item.priority) ? item.priority : 0,
      addedAt: item.addedAt || new Date(),
    });
  }

  this.products = Array.from(seen.values()).sort((a, b) => a.priority - b.priority);
});

productDataSetSchema.index({ slug: 1 }, { unique: true });
productDataSetSchema.index({ isDeleted: 1, createdAt: -1 });
productDataSetSchema.index({ isActive: 1, isDeleted: 1 });

export default mongoose.models.ProductDataSet ||
  mongoose.model("ProductDataSet", productDataSetSchema);
