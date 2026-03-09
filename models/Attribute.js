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
const ATTRIBUTE_TYPES = ["product", "variant", "specification"];
const ATTRIBUTE_INPUT_TYPES = ["dropdown", "text", "number"];
const ATTRIBUTE_STATUS = ["active", "inactive"];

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
    slug: { type: String, required: true, trim: true },
    code: { type: String, trim: true, lowercase: true, default: "" },
    description: { type: String, default: "" },
    attributeType: {
      type: String,
      enum: ATTRIBUTE_TYPES,
      default: "product",
      index: true,
    },
    inputType: {
      type: String,
      enum: ATTRIBUTE_INPUT_TYPES,
      default: "dropdown",
    },
    productAttributeKey: {
      type: String,
      enum: PRODUCT_ATTRIBUTE_KEYS,
      default: "custom",
      index: true,
    },
    source: {
      platform: { type: String, trim: true, default: "legacy-import" },
      wpAttributeId: { type: Number },
      wpTaxonomy: { type: String, trim: true, default: "" },
    },
    terms: { type: [attributeTermSchema], default: [] },
    sortOrder: { type: Number, default: 0 },
    useInFilter: { type: Boolean, default: false, index: true },
    useInSchema: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ATTRIBUTE_STATUS,
      default: "active",
      index: true,
    },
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

  this.code = slugify(this.code || this.slug || this.name).replace(/-/g, "_");
  if (!this.code) {
    this.code = "attribute";
  }

  if (typeof this.status !== "string" || !ATTRIBUTE_STATUS.includes(this.status)) {
    this.status = this.isActive === false ? "inactive" : "active";
  }
  this.isActive = this.status === "active";

  if (this.attributeType === "specification") {
    this.useInFilter = false;
  }

  // Schema usage is now always enabled for all active catalog attributes.
  this.useInSchema = true;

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
attributeSchema.index({ code: 1 }, { unique: true, sparse: true });
attributeSchema.index({ isDeleted: 1, createdAt: -1 });
attributeSchema.index({ isActive: 1, isDeleted: 1 });
attributeSchema.index({ attributeType: 1, status: 1, sortOrder: 1 });

export { PRODUCT_ATTRIBUTE_KEYS, ATTRIBUTE_TYPES, ATTRIBUTE_INPUT_TYPES, ATTRIBUTE_STATUS };
export default mongoose.models.Attribute || mongoose.model("Attribute", attributeSchema);
