import mongoose from "mongoose";

const headerMenuChildSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, required: true },
    href: { type: String, trim: true, required: true },
  },
  { _id: false, strict: true },
);

const headerMenuItemSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, required: true },
    href: { type: String, trim: true, required: true },
    items: { type: [headerMenuChildSchema], default: [] },
  },
  { _id: false, strict: true },
);

const footerOfficeBlockSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    address: { type: String, trim: true, required: true },
  },
  { _id: false, strict: true },
);

const footerLinkSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, required: true },
    href: { type: String, trim: true, required: true },
  },
  { _id: false, strict: true },
);

const footerColumnSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    links: { type: [footerLinkSchema], default: [] },
  },
  { _id: false, strict: true },
);

const shopByPriceItemSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, required: true },
    href: { type: String, trim: true, required: true },
  },
  { _id: false, strict: true },
);

const shopByBrandItemSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    href: { type: String, trim: true, required: true },
    image: { type: String, trim: true, required: true },
    alt: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const businessFeatureSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    description: { type: String, trim: true, required: true },
  },
  { _id: false, strict: true },
);

const settingsSchema = new mongoose.Schema(
  {
    siteName: { type: String, trim: true, default: "" },
    logo: { type: String, default: "" },
    phone: { type: String, trim: true, default: "" },
    whatsapp: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    address: { type: String, trim: true, default: "" },
    socialLinks: { type: mongoose.Schema.Types.Mixed, default: {} },
    defaultSeo: { type: mongoose.Schema.Types.Mixed, default: {} },
    headerMenu: { type: [headerMenuItemSchema], default: [] },
    headerCartHref: { type: String, trim: true, default: "/store" },
    headerAccountHref: { type: String, trim: true, default: "/my-account" },
    footerLogoUrl: { type: String, default: "" },
    footerBackgroundImage: { type: String, default: "" },
    footerOfficeBlocks: { type: [footerOfficeBlockSchema], default: [] },
    footerRegisteredOfficeLabel: { type: String, trim: true, default: "" },
    footerRegisteredOfficeText: { type: String, trim: true, default: "" },
    footerColumns: { type: [footerColumnSchema], default: [] },
    footerSupportTitle: { type: String, trim: true, default: "" },
    footerSupportEmail: { type: String, trim: true, default: "" },
    footerSupportPhone: { type: String, trim: true, default: "" },
    footerLegalDescription: { type: String, trim: true, default: "" },
    footerGstLabel: { type: String, trim: true, default: "" },
    footerGstNumber: { type: String, trim: true, default: "" },
    footerPolicyPrefix: { type: String, trim: true, default: "" },
    footerPolicyLinks: { type: [footerLinkSchema], default: [] },
    footerPolicySuffix: { type: String, trim: true, default: "" },
    footerCopyrightText: { type: String, trim: true, default: "" },
    sharedShopByBrandTitle: { type: String, trim: true, default: "" },
    sharedShopByBrandItems: { type: [shopByBrandItemSchema], default: [] },
    sharedShopByPriceTitle: { type: String, trim: true, default: "" },
    sharedShopByPriceItems: { type: [shopByPriceItemSchema], default: [] },
    sharedGoogleReviewsLogoUrl: { type: String, trim: true, default: "" },
    sharedGoogleReviewsSubtitle: { type: String, trim: true, default: "" },
    sharedGoogleReviewsSourceUrl: { type: String, trim: true, default: "" },
    sharedGoogleReviewsWriteReviewUrl: { type: String, trim: true, default: "" },
    sharedBusinessTitlePrefix: { type: String, trim: true, default: "" },
    sharedBusinessTitleHighlight: { type: String, trim: true, default: "" },
    sharedBusinessFeatures: { type: [businessFeatureSchema], default: [] },
    sharedHappyCustomersTitle: { type: String, trim: true, default: "" },
    sharedInstagramAccessToken: { type: String, trim: true, default: "" },
    sharedInstagramUserId: { type: String, trim: true, default: "" },
    sharedInstagramUsername: { type: String, trim: true, default: "" },
    sharedInstagramProfileUrl: { type: String, trim: true, default: "" },
    checkoutCodConfirmationFee: { type: Number, min: 0, default: 100 },
    checkoutCodMessage: { type: String, trim: true, default: "" },
    checkoutPayAfterDeliveryMessage: { type: String, trim: true, default: "" },
    checkoutPayAfterDeliveryPincodes: { type: [String], default: [] },
    checkoutPhonePeEnabled: { type: Boolean, default: true },
    checkoutPhonePeMerchantId: { type: String, trim: true, default: "" },
    checkoutPhonePeSaltKey: { type: String, trim: true, default: "" },
    checkoutPhonePeSaltIndex: { type: String, trim: true, default: "1" },
    checkoutPhonePeEnvironment: { type: String, trim: true, default: "PRODUCTION" },
    homePageDraft: { type: mongoose.Schema.Types.Mixed, default: {} },
    homePagePublished: { type: mongoose.Schema.Types.Mixed, default: {} },
    homePageDraftUpdatedAt: { type: Date, default: null },
    homePagePublishedAt: { type: Date, default: null },
    aboutPageDraft: { type: mongoose.Schema.Types.Mixed, default: {} },
    aboutPagePublished: { type: mongoose.Schema.Types.Mixed, default: {} },
    aboutPageDraftUpdatedAt: { type: Date, default: null },
    aboutPagePublishedAt: { type: Date, default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

export default mongoose.models.Settings || mongoose.model("Settings", settingsSchema);
