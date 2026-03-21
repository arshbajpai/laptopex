import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { SEO_FIELDS } from "../config/model-constants";
import { buildTagSlugs, normalizeTagArray } from "../utils/tagUtils";

function normalizeCategoryArray(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  const seen = new Set();
  const normalized = [];

  values.forEach((item) => {
    const name = String(item || "").trim();
    const slug = slugify(name);
    if (!name || !slug || seen.has(slug)) {
      return;
    }
    seen.add(slug);
    normalized.push(name);
  });

  return normalized;
}

function buildCategorySlugs(values) {
  return normalizeCategoryArray(values).map((item) => slugify(item)).filter(Boolean);
}

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    excerpt: { type: String, default: "" },
    content: { type: String, default: "" },
    featuredImage: { type: String, default: "" },
    author: { type: String, trim: true, default: "Laptopex" },
    authorSlug: { type: String, trim: true, default: "laptopex", index: true },
    category: { type: String, trim: true, default: "", index: true },
    categorySlug: { type: String, trim: true, default: "", index: true },
    categories: { type: [String], default: [], index: true },
    categorySlugs: { type: [String], default: [], index: true },
    tags: { type: [String], default: [], index: true },
    tagSlugs: { type: [String], default: [], index: true },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    source: {
      platform: { type: String, trim: true, default: "manual" },
      wpPostId: { type: Number, unique: true, sparse: true },
    },
    seo: SEO_FIELDS,
    publishedAt: { type: Date },
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueBlogSlug(model, input, excludeId = null) {
  const baseSlug = slugify(input) || "blog";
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

blogSchema.pre("validate", async function blogPreValidate() {
  const slugSeed =
    this.isModified("slug") && this.slug ? this.slug : this.slug || this.title || "blog";
  const shouldRefreshSlug =
    this.isNew || this.isModified("title") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueBlogSlug(this.constructor, slugSeed, this._id);
  }

  let categoryNames = normalizeCategoryArray(this.categories);
  let categorySlugs = Array.isArray(this.categorySlugs)
    ? this.categorySlugs.map((item) => slugify(item)).filter(Boolean)
    : [];

  if (categoryNames.length === 0 && this.category) {
    categoryNames = normalizeCategoryArray([this.category]);
  }

  if (categorySlugs.length === 0 && categoryNames.length > 0) {
    categorySlugs = buildCategorySlugs(categoryNames);
  }

  if (this.categorySlug) {
    const primarySlug = slugify(this.categorySlug);
    if (primarySlug && !categorySlugs.includes(primarySlug)) {
      categorySlugs = [primarySlug, ...categorySlugs];
    }
  }

  if (this.category) {
    const primaryName = String(this.category || "").trim();
    if (primaryName && !categoryNames.includes(primaryName)) {
      categoryNames = [primaryName, ...categoryNames];
    }
  }

  this.categories = categoryNames;
  this.categorySlugs = categorySlugs;
  this.category = categoryNames[0] || "";
  this.categorySlug = categorySlugs[0] || "";

  if (this.isModified("tags") || !Array.isArray(this.tagSlugs) || this.tagSlugs.length === 0) {
    this.tags = normalizeTagArray(this.tags);
    this.tagSlugs = buildTagSlugs(this.tags);
  }

  const normalizedAuthor = typeof this.author === "string" ? this.author.trim() : "";
  this.author = normalizedAuthor || "Laptopex";
  this.authorSlug = slugify(this.author) || "laptopex";
});

blogSchema.index({ isDeleted: 1, isActive: 1, publishedAt: -1 });
blogSchema.index({ categorySlug: 1, publishedAt: -1 });
blogSchema.index({ categorySlugs: 1, publishedAt: -1 });
blogSchema.index({ authorSlug: 1, publishedAt: -1 });
blogSchema.index({ tagSlugs: 1, publishedAt: -1 });

export default mongoose.models.Blog || mongoose.model("Blog", blogSchema);
