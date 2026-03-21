import mongoose from "mongoose";
import slugify from "../utils/slugify";

const blogCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, index: true },
    description: { type: String, default: "" },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    source: {
      platform: { type: String, trim: true, default: "manual" },
      wpTermId: { type: Number, unique: true, sparse: true },
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueCategorySlug(model, input, excludeId = null) {
  const baseSlug = slugify(input) || "blog-category";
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

blogCategorySchema.pre("validate", async function blogCategoryPreValidate() {
  const nextName = typeof this.name === "string" ? this.name.trim() : "";
  this.name = nextName;

  const seed =
    this.isModified("slug") && this.slug ? this.slug : this.slug || this.name || "blog-category";
  const shouldRefreshSlug =
    this.isNew || this.isModified("name") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueCategorySlug(this.constructor, seed, this._id);
  }
});

blogCategorySchema.index({ isDeleted: 1, isActive: 1, name: 1 });

export default mongoose.models.BlogCategory || mongoose.model("BlogCategory", blogCategorySchema);

