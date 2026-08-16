import mongoose from "mongoose";

const CUSTOMER_FEED_STATUS = ["active", "inactive"];

const customerFeedSchema = new mongoose.Schema(
  {
    imagePath: { type: String, required: true, trim: true },
    imageKey: { type: String, trim: true, default: "" },
    thumbnailPath: { type: String, required: true, trim: true },
    thumbnailKey: { type: String, trim: true, default: "" },
    imageWidth: { type: Number, default: 0, min: 0 },
    imageHeight: { type: Number, default: 0, min: 0 },
    thumbnailWidth: { type: Number, default: 0, min: 0 },
    thumbnailHeight: { type: Number, default: 0, min: 0 },
    instagramUrl: { type: String, trim: true, default: "" },
    customerName: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    // Locality / area within the city ("Dwarka", "Indirapuram", "Sector 62").
    // Split out of `city`, which had localities typed straight into it.
    address: { type: String, trim: true, default: "" },
    laptopModel: { type: String, trim: true, default: "" },
    caption: { type: String, trim: true, default: "" },
    altText: { type: String, trim: true, default: "" },
    displayOrder: { type: Number, default: 0, index: true },
    status: {
      type: String,
      enum: CUSTOMER_FEED_STATUS,
      default: "active",
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  },
  {
    strict: true,
    timestamps: true,
    collection: "customer_feeds",
  },
);

customerFeedSchema.index({ status: 1, displayOrder: 1, createdAt: -1 });
customerFeedSchema.index({ displayOrder: 1, _id: 1 });
customerFeedSchema.index({ createdAt: -1 });
customerFeedSchema.index({
  customerName: "text",
  city: "text",
  address: "text",
  laptopModel: "text",
  caption: "text",
});

export { CUSTOMER_FEED_STATUS };
export default mongoose.models.CustomerFeed || mongoose.model("CustomerFeed", customerFeedSchema);
