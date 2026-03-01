import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { SEO_FIELDS } from "../config/model-constants";

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
    description: { type: String, default: "" },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      default: null,
      index: true,
    },
    image: { type: String, default: "" },
    isActive: { type: Boolean, default: true, index: true },
    isFeatured: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false, index: true },
    seo: SEO_FIELDS,
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueCategorySlug(model, input, excludeId = null) {
  const baseSlug = slugify(input) || "category";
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

categorySchema.pre("validate", async function categoryPreValidate() {
  if (this.parentId && this._id && this.parentId.toString() === this._id.toString()) {
    this.invalidate("parentId", "Category cannot be parent of itself.");
    return;
  }

  if (!this.name) {
    return;
  }

  const slugSeed = this.isModified("slug") ? this.slug : this.name;
  const shouldRefreshSlug =
    this.isNew || this.isModified("name") || this.isModified("slug") || !this.slug;

  if (shouldRefreshSlug) {
    this.slug = await getUniqueCategorySlug(this.constructor, slugSeed, this._id);
  }
});

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ isDeleted: 1, createdAt: -1 });
categorySchema.index({ isActive: 1, isDeleted: 1 });

export default mongoose.models.Category || mongoose.model("Category", categorySchema);
