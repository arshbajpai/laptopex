import mongoose from "mongoose";
import slugify from "../utils/slugify";
import { SEO_FIELDS } from "../config/model-constants";
import { CITY_PAGE_TEMPLATE_IDS } from "../config/city-page-cms";

const citySectionSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, trim: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    _id: false,
    strict: true,
  },
);

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, trim: true, default: "" },
    answer: { type: String, trim: true, default: "" },
  },
  {
    _id: false,
    strict: true,
  },
);

const cityPageSchema = new mongoose.Schema(
  {
    cityName: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true, trim: true },
    templateId: {
      type: String,
      enum: Object.values(CITY_PAGE_TEMPLATE_IDS),
      default: CITY_PAGE_TEMPLATE_IDS.CITY_1,
      index: true,
    },
    templateKey: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["draft", "public"],
      default: "draft",
      index: true,
    },
    datasets: { type: mongoose.Schema.Types.Mixed, default: {} },
    content: { type: mongoose.Schema.Types.Mixed, default: {} },
    happyCustomersPriorityCity: { type: String, trim: true, default: null },
    bannerImage: { type: String, default: "" },
    introContent: { type: String, default: "" },
    sections: { type: [citySectionSchema], default: [] },
    faq: { type: [faqSchema], default: [] },
    publishedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    seo: SEO_FIELDS,
  },
  {
    strict: true,
    timestamps: true,
  },
);

async function getUniqueCityPageSlug(model, source, excludeId = null) {
  const baseSlug = slugify(source) || "city-page";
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

cityPageSchema.pre("validate", async function cityPagePreValidate() {
  const slugSource = this.slug || this.cityName;
  if (!slugSource) {
    return;
  }

  if (
    this.isNew ||
    this.isModified("slug") ||
    (!this.slug && this.isModified("cityName"))
  ) {
    this.slug = await getUniqueCityPageSlug(this.constructor, slugSource, this._id);
  }
});

cityPageSchema.index({ slug: 1 }, { unique: true });
cityPageSchema.index({ isDeleted: 1, createdAt: -1 });
cityPageSchema.index({ status: 1, isDeleted: 1, updatedAt: -1 });

export default mongoose.models.CityPage || mongoose.model("CityPage", cityPageSchema);
