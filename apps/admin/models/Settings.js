import mongoose from "mongoose";
import { DEFAULT_SMTP_SETTINGS } from "@/config/smtp-settings-defaults";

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
    mapLink: { type: String, trim: true, default: "" },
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

const blogHighlightItemSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    image: { type: String, trim: true, required: true },
    alt: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const popupFormFieldSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, required: true },
    purpose: {
      type: String,
      trim: true,
      enum: ["name", "phone", "email", "message", "custom"],
      default: "custom",
    },
    label: { type: String, trim: true, default: "" },
    placeholder: { type: String, trim: true, default: "" },
    inputType: {
      type: String,
      trim: true,
      enum: ["text", "tel", "email", "textarea"],
      default: "text",
    },
    required: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
  },
  { _id: false, strict: true },
);

const supportIssueCategorySchema = new mongoose.Schema(
  {
    value: { type: String, trim: true, required: true },
    label: { type: String, trim: true, required: true },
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
    headerFavicon: { type: String, trim: true, default: "" },
    headerCartHref: { type: String, trim: true, default: "/store" },
    headerAccountHref: { type: String, trim: true, default: "/customer-dashboard" },
    footerLogoUrl: { type: String, default: "" },
    footerBackgroundImage: { type: String, default: "" },
    footerOfficeBlocks: { type: [footerOfficeBlockSchema], default: [] },
    footerRegisteredOfficeLabel: { type: String, trim: true, default: "" },
    footerRegisteredOfficeText: { type: String, trim: true, default: "" },
    footerColumns: { type: [footerColumnSchema], default: [] },
    footerSupportTitle: { type: String, trim: true, default: "" },
    footerSupportEmail: { type: String, trim: true, default: "" },
    footerSupportPhone: { type: String, trim: true, default: "" },
    supportEnabled: { type: Boolean, default: true },
    supportTicketPrefix: { type: String, trim: true, default: "LEX-" },
    supportLastTicketNumber: { type: Number, min: 0, default: 2441 },
    supportIssueCategories: { type: [supportIssueCategorySchema], default: [] },
    supportMaxAttachmentsPerTicket: { type: Number, min: 1, max: 10, default: 3 },
    supportMaxAttachmentSizeMb: { type: Number, min: 1, max: 20, default: 5 },
    supportAcceptedAttachmentExtensions: { type: [String], default: [] },
    supportAutoAssignEnabled: { type: Boolean, default: false },
    supportCustomerCanReopen: { type: Boolean, default: true },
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
    googleReviewsPlaceId: { type: String, trim: true, default: "" },
    googleReviewsApiKey: { type: String, trim: true, default: "" },
    googleReviewsAutoSyncEnabled: { type: Boolean, default: true },
    googleReviewsSyncIntervalHours: { type: Number, min: 1, max: 168, default: 12 },
    googleReviewsLastSyncedAt: { type: Date, default: null },
    googleReviewsLastSyncStatus: { type: String, trim: true, default: "" },
    googleReviewsLastSyncMessage: { type: String, trim: true, default: "" },
    googleReviewsPageName: { type: String, trim: true, default: "" },
    googleReviewsPageMapsUrl: { type: String, trim: true, default: "" },
    googleReviewsPageRatingScore: { type: String, trim: true, default: "" },
    googleReviewsPageRatingCount: { type: String, trim: true, default: "" },
    sharedBusinessTitlePrefix: { type: String, trim: true, default: "" },
    sharedBusinessTitleHighlight: { type: String, trim: true, default: "" },
    sharedBusinessFeatures: { type: [businessFeatureSchema], default: [] },
    sharedBlogHighlightsEnabled: { type: Boolean, default: true },
    sharedBlogHighlightsTitle: { type: String, trim: true, default: "" },
    sharedBlogHighlightsItems: { type: [blogHighlightItemSchema], default: [] },
    sharedHappyCustomersTitle: { type: String, trim: true, default: "" },
    sharedHappyCustomersProfileUrl: { type: String, trim: true, default: "" },
    checkoutCodConfirmationFee: { type: Number, min: 0, default: 100 },
    checkoutCodMessage: { type: String, trim: true, default: "" },
    checkoutPayAfterDeliveryMessage: { type: String, trim: true, default: "" },
    checkoutPayAfterDeliveryPincodes: { type: [String], default: [] },
    checkoutPhonePeEnabled: { type: Boolean, default: true },
    checkoutPhonePeMerchantId: { type: String, trim: true, default: "" },
    checkoutPhonePeSaltKey: { type: String, trim: true, default: "" },
    checkoutPhonePeSaltIndex: { type: String, trim: true, default: "1" },
    checkoutPhonePeEnvironment: { type: String, trim: true, default: "PRODUCTION" },
    smtpEnabled: { type: Boolean, default: false },
    smtpHost: { type: String, trim: true, default: DEFAULT_SMTP_SETTINGS.host },
    smtpPort: { type: Number, min: 1, max: 65535, default: DEFAULT_SMTP_SETTINGS.port },
    smtpSecure: { type: Boolean, default: DEFAULT_SMTP_SETTINGS.secure },
    smtpUsername: { type: String, trim: true, default: "" },
    smtpPassword: { type: String, trim: true, default: "" },
    smtpFromName: { type: String, trim: true, default: DEFAULT_SMTP_SETTINGS.fromName },
    smtpFromEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: DEFAULT_SMTP_SETTINGS.fromEmail,
    },
    smtpReplyToEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: DEFAULT_SMTP_SETTINGS.replyToEmail,
    },
    popupEnabled: { type: Boolean, default: false },
    popupDelaySeconds: { type: Number, min: 0, max: 120, default: 5 },
    popupAutoCloseSeconds: { type: Number, min: 0, max: 300, default: 0 },
    popupMaxDisplayPerUser: { type: Number, min: 1, max: 20, default: 3 },
    popupStopAfterSubmission: { type: Boolean, default: true },
    popupDeviceMode: {
      type: String,
      trim: true,
      enum: ["desktop", "mobile", "both"],
      default: "both",
    },
    popupExitIntentEnabled: { type: Boolean, default: false },
    popupScrollTriggerEnabled: { type: Boolean, default: false },
    popupScrollTriggerPercent: { type: Number, min: 1, max: 95, default: 40 },
    popupAllPages: { type: Boolean, default: true },
    popupTargetHomePage: { type: Boolean, default: true },
    popupTargetCategoryPages: { type: Boolean, default: true },
    popupTargetProductPages: { type: Boolean, default: true },
    popupUrlContainsRules: { type: [String], default: [] },
    popupExcludeUrlContainsRules: { type: [String], default: [] },
    popupHeading: { type: String, trim: true, default: "" },
    popupDescription: { type: String, trim: true, default: "" },
    popupFormHeading: { type: String, trim: true, default: "" },
    popupFormDescription: { type: String, trim: true, default: "" },
    popupSubmitLabel: { type: String, trim: true, default: "" },
    popupSubmittingLabel: { type: String, trim: true, default: "" },
    popupBottomNote: { type: String, trim: true, default: "" },
    popupRedirectPath: { type: String, trim: true, default: "/thank-you" },
    popupTrustPoints: { type: [String], default: [] },
    popupFormFields: { type: [popupFormFieldSchema], default: [] },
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

function shouldRebuildSettingsModel(model) {
  if (!model?.schema) {
    return true;
  }

  return (
    !model.schema.path("smtpHost") ||
    !model.schema.path("googleReviewsPlaceId") ||
    !model.schema.path("popupExcludeUrlContainsRules")
  );
}

let SettingsModel = mongoose.models.Settings;

// In local dev, Next hot reload can keep an older compiled model alive even after the schema adds new fields.
// Rebuilding the model here prevents silent drops when saving newly introduced settings paths like SMTP.
if (shouldRebuildSettingsModel(SettingsModel)) {
  if (mongoose.models.Settings) {
    delete mongoose.models.Settings;
  }
  if (mongoose.connection?.models?.Settings) {
    delete mongoose.connection.models.Settings;
  }
  SettingsModel = mongoose.model("Settings", settingsSchema);
}

export default SettingsModel;
