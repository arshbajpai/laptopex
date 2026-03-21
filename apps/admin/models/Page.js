import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { PAGE_TYPES, SEO_FIELDS } from "../config/model-constants";

const sectionSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, trim: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    _id: false,
    strict: true,
  },
);

const pageSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
    pageType: { type: String, enum: PAGE_TYPES, default: "static" },
    sections: { type: [sectionSchema], default: [] },
    isDeleted: { type: Boolean, default: false, index: true },
    seo: SEO_FIELDS,
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniquePageSlug(model, source, excludeId = null) {
  const baseSlug = slugify(source) || "page";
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

pageSchema.pre("validate", async function pagePreValidate() {
  const slugSource = this.slug || this.title;
  if (!slugSource) {
    return;
  }

  if (
    this.isNew ||
    this.isModified("slug") ||
    (!this.slug && this.isModified("title"))
  ) {
    this.slug = await getUniquePageSlug(this.constructor, slugSource, this._id);
  }
});

pageSchema.index({ slug: 1 }, { unique: true });
pageSchema.index({ isDeleted: 1, createdAt: -1 });
pageSchema.index({ pageType: 1, isDeleted: 1 });

export default mongoose.models.Page || mongoose.model("Page", pageSchema);
