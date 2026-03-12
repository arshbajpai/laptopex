import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { SEO_FIELDS } from "../config/model-constants";
import { buildTagSlugs, normalizeTagArray } from "../utils/tagUtils";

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

  if (!this.categorySlug && this.category) {
    this.categorySlug = slugify(this.category);
  }

  this.tags = normalizeTagArray(this.tags);
  this.tagSlugs = buildTagSlugs(this.tags);

  const normalizedAuthor = typeof this.author === "string" ? this.author.trim() : "";
  this.author = normalizedAuthor || "Laptopex";
  this.authorSlug = slugify(this.author) || "laptopex";
});

blogSchema.index({ isDeleted: 1, isActive: 1, publishedAt: -1 });
blogSchema.index({ categorySlug: 1, publishedAt: -1 });
blogSchema.index({ authorSlug: 1, publishedAt: -1 });
blogSchema.index({ tagSlugs: 1, publishedAt: -1 });

export default mongoose.models.Blog || mongoose.model("Blog", blogSchema);
