import mongoose from "mongoose";
import slugify from "../utils/slugify";

const attributeSetEntrySchema = new mongoose.Schema(
  {
    attributeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Attribute",
      required: true,
      index: true,
    },
    sortOrder: { type: Number, default: 0, min: 0 },
    addedAt: { type: Date, default: Date.now },
  },
  {
    _id: false,
    strict: true,
  },
);

const attributeSetSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    attributes: { type: [attributeSetEntrySchema], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueAttributeSetSlug(model, input, excludeId = null) {
  const baseSlug = slugify(input) || "attribute-set";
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

attributeSetSchema.pre("validate", async function attributeSetPreValidate() {
  if (!this.name) {
    return;
  }

  const slugSeed = this.isModified("slug") && this.slug ? this.slug : this.name;
  const shouldRefreshSlug =
    this.isNew || this.isModified("name") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueAttributeSetSlug(this.constructor, slugSeed, this._id);
  }

  if (!Array.isArray(this.attributes)) {
    this.attributes = [];
    return;
  }

  const seen = new Map();
  for (const item of this.attributes) {
    const attributeId = item?.attributeId ? String(item.attributeId) : "";
    if (!attributeId) {
      continue;
    }

    seen.set(attributeId, {
      attributeId: item.attributeId,
      sortOrder: Number.isFinite(item.sortOrder) ? item.sortOrder : 0,
      addedAt: item.addedAt || new Date(),
    });
  }

  this.attributes = Array.from(seen.values()).sort((a, b) => a.sortOrder - b.sortOrder);
});

attributeSetSchema.index({ isDeleted: 1, createdAt: -1 });
attributeSetSchema.index({ isActive: 1, isDeleted: 1 });

export default mongoose.models.AttributeSet ||
  mongoose.model("AttributeSet", attributeSetSchema);
