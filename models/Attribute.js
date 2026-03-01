import mongoose from "mongoose";
import slugify from "../utils/slugify";

const PRODUCT_ATTRIBUTE_KEYS = [
  "processor",
  "ram",
  "storage",
  "screenSize",
  "generation",
  "custom",
];

const attributeTermSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    source: {
      wpTermId: { type: Number },
    },
  },
  {
    _id: false,
    strict: true,
  },
);

const attributeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
    description: { type: String, default: "" },
    productAttributeKey: {
      type: String,
      enum: PRODUCT_ATTRIBUTE_KEYS,
      default: "custom",
      index: true,
    },
    source: {
      platform: { type: String, trim: true, default: "wordpress" },
      wpAttributeId: { type: Number },
      wpTaxonomy: { type: String, trim: true, default: "" },
    },
    terms: { type: [attributeTermSchema], default: [] },
    sortOrder: { type: Number, default: 0 },
    useInFilter: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueAttributeSlug(model, input, excludeId = null) {
  const baseSlug = slugify(input) || "attribute";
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

attributeSchema.pre("validate", async function attributePreValidate() {
  if (!this.name) {
    return;
  }

  if (this.source?.wpTaxonomy) {
    this.source.wpTaxonomy = this.source.wpTaxonomy.trim().toLowerCase();
  }

  const slugSeed = this.isModified("slug") ? this.slug : this.name;
  const shouldRefreshSlug =
    this.isNew || this.isModified("name") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueAttributeSlug(this.constructor, slugSeed, this._id);
  }

  if (!Array.isArray(this.terms)) {
    this.terms = [];
    return;
  }

  const uniqueTerms = [];
  const seen = new Set();

  for (const term of this.terms) {
    if (!term || !term.name) {
      continue;
    }

    const normalizedName = String(term.name).trim();
    if (!normalizedName) {
      continue;
    }

    const normalizedSlug = slugify(term.slug || normalizedName);
    if (!normalizedSlug || seen.has(normalizedSlug)) {
      continue;
    }

    seen.add(normalizedSlug);
    uniqueTerms.push({
      name: normalizedName,
      slug: normalizedSlug,
      source: term.source?.wpTermId
        ? { wpTermId: Number(term.source.wpTermId) }
        : undefined,
    });
  }

  this.terms = uniqueTerms;
});

attributeSchema.index({ slug: 1 }, { unique: true });
attributeSchema.index({ "source.wpTaxonomy": 1 }, { unique: true, sparse: true });
attributeSchema.index({ isDeleted: 1, createdAt: -1 });
attributeSchema.index({ isActive: 1, isDeleted: 1 });

export { PRODUCT_ATTRIBUTE_KEYS };
export default mongoose.models.Attribute || mongoose.model("Attribute", attributeSchema);
