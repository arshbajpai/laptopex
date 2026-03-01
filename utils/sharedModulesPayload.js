import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeHref(value) {
  const href = normalizeText(value);
  if (!href) {
    return "";
  }

  if (/^https?:\/\//i.test(href) || href.startsWith("/") || href.startsWith("#")) {
    return href;
  }

  return `/${href.replace(/^\/+/, "")}`;
}

function normalizeUrl(value) {
  const url = normalizeText(value);
  if (!url) {
    return "";
  }

  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  return "";
}

function normalizeShopByPriceItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      const label = normalizeText(item?.label);
      const href = normalizeHref(item?.href);
      if (!label || !href) {
        return null;
      }

      return { label, href };
    })
    .filter(Boolean);
}

function normalizeShopByBrandItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      const title = normalizeText(item?.title);
      const href = normalizeHref(item?.href);
      const image = normalizeText(item?.image);
      const alt = normalizeText(item?.alt);
      if (!title || !href || !image) {
        return null;
      }

      return { title, href, image, alt };
    })
    .filter(Boolean);
}

function normalizeBusinessFeatures(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      const title = normalizeText(item?.title);
      const description = normalizeText(item?.description);
      if (!title || !description) {
        return null;
      }

      return { title, description };
    })
    .filter(Boolean);
}

function normalizeProfileUrl(value, usernameFallback) {
  const input = normalizeText(value);
  if (/^https?:\/\//i.test(input)) {
    return input;
  }

  const username = normalizeText(usernameFallback);
  if (!username) {
    return "";
  }

  return `https://www.instagram.com/${username.replace(/^@/, "")}/`;
}

export function buildSharedModulesPayload(body) {
  const shopByBrandTitle = normalizeText(body?.shopByBrandTitle);
  const shopByBrandItems = normalizeShopByBrandItems(body?.shopByBrandItems);
  const shopByPriceTitle = normalizeText(body?.shopByPriceTitle);
  const shopByPriceItems = normalizeShopByPriceItems(body?.shopByPriceItems);
  const googleReviewsLogoUrl = normalizeText(body?.googleReviewsLogoUrl);
  const googleReviewsSubtitle = normalizeText(body?.googleReviewsSubtitle);
  const googleReviewsSourceUrl = normalizeUrl(body?.googleReviewsSourceUrl);
  const googleReviewsWriteReviewUrl = normalizeText(body?.googleReviewsWriteReviewUrl);
  const businessTitlePrefix = normalizeText(body?.businessTitlePrefix);
  const businessTitleHighlight = normalizeText(body?.businessTitleHighlight);
  const businessFeatures = normalizeBusinessFeatures(body?.businessFeatures);
  const happyCustomersTitle = normalizeText(body?.happyCustomersTitle);
  const instagramAccessToken = normalizeText(body?.instagramAccessToken);
  const instagramUserId = normalizeText(body?.instagramUserId);
  const instagramUsername = normalizeText(body?.instagramUsername).replace(/^@/, "");
  const instagramProfileUrl = normalizeProfileUrl(body?.instagramProfileUrl, instagramUsername);

  if (!shopByBrandTitle) {
    return { error: "Shop By Brand title is required." };
  }
  if (shopByBrandItems.length === 0) {
    return { error: "Add at least one Shop By Brand item." };
  }
  if (!shopByPriceTitle) {
    return { error: "Shop By Price title is required." };
  }
  if (shopByPriceItems.length === 0) {
    return { error: "Add at least one Shop By Price item." };
  }
  if (!googleReviewsLogoUrl) {
    return { error: "Google Reviews logo URL is required." };
  }
  if (!googleReviewsSubtitle) {
    return { error: "Google Reviews subtitle is required." };
  }
  if (!businessTitlePrefix) {
    return { error: "Business section title prefix is required." };
  }
  if (!businessTitleHighlight) {
    return { error: "Business section title highlight is required." };
  }
  if (businessFeatures.length === 0) {
    return { error: "Add at least one business feature row." };
  }
  if (!happyCustomersTitle) {
    return { error: "Happy customers title is required." };
  }
  if (!instagramUsername) {
    return { error: "Instagram username is required." };
  }

  return {
    value: {
      sharedShopByBrandTitle: shopByBrandTitle,
      sharedShopByBrandItems: shopByBrandItems,
      sharedShopByPriceTitle: shopByPriceTitle,
      sharedShopByPriceItems: shopByPriceItems,
      sharedGoogleReviewsLogoUrl: googleReviewsLogoUrl,
      sharedGoogleReviewsSubtitle: googleReviewsSubtitle,
      sharedGoogleReviewsSourceUrl: googleReviewsSourceUrl,
      sharedGoogleReviewsWriteReviewUrl: googleReviewsWriteReviewUrl,
      sharedBusinessTitlePrefix: businessTitlePrefix,
      sharedBusinessTitleHighlight: businessTitleHighlight,
      sharedBusinessFeatures: businessFeatures,
      sharedHappyCustomersTitle: happyCustomersTitle,
      sharedInstagramAccessToken: instagramAccessToken,
      sharedInstagramUserId: instagramUserId,
      sharedInstagramUsername: instagramUsername,
      sharedInstagramProfileUrl: instagramProfileUrl,
    },
  };
}

function buildBaseSharedSettings(settingsDoc) {
  const shopByBrandItems = normalizeShopByBrandItems(settingsDoc?.sharedShopByBrandItems);
  const shopByPriceItems = normalizeShopByPriceItems(settingsDoc?.sharedShopByPriceItems);
  const businessFeatures = normalizeBusinessFeatures(settingsDoc?.sharedBusinessFeatures);
  const instagramUsername =
    normalizeText(settingsDoc?.sharedInstagramUsername).replace(/^@/, "") ||
    DEFAULT_SHARED_MODULE_SETTINGS.instagramUsername;

  return {
    shopByBrandTitle:
      normalizeText(settingsDoc?.sharedShopByBrandTitle) || DEFAULT_SHARED_MODULE_SETTINGS.shopByBrandTitle,
    shopByBrandItems:
      shopByBrandItems.length > 0 ? shopByBrandItems : DEFAULT_SHARED_MODULE_SETTINGS.shopByBrandItems,
    shopByPriceTitle:
      normalizeText(settingsDoc?.sharedShopByPriceTitle) || DEFAULT_SHARED_MODULE_SETTINGS.shopByPriceTitle,
    shopByPriceItems:
      shopByPriceItems.length > 0 ? shopByPriceItems : DEFAULT_SHARED_MODULE_SETTINGS.shopByPriceItems,
    googleReviewsLogoUrl:
      normalizeText(settingsDoc?.sharedGoogleReviewsLogoUrl) ||
      DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsLogoUrl,
    googleReviewsSubtitle:
      normalizeText(settingsDoc?.sharedGoogleReviewsSubtitle) ||
      DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsSubtitle,
    googleReviewsSourceUrl: normalizeUrl(settingsDoc?.sharedGoogleReviewsSourceUrl),
    googleReviewsWriteReviewUrl:
      normalizeText(settingsDoc?.sharedGoogleReviewsWriteReviewUrl) ||
      DEFAULT_SHARED_MODULE_SETTINGS.googleReviewsWriteReviewUrl,
    businessTitlePrefix:
      normalizeText(settingsDoc?.sharedBusinessTitlePrefix) ||
      DEFAULT_SHARED_MODULE_SETTINGS.businessTitlePrefix,
    businessTitleHighlight:
      normalizeText(settingsDoc?.sharedBusinessTitleHighlight) ||
      DEFAULT_SHARED_MODULE_SETTINGS.businessTitleHighlight,
    businessFeatures:
      businessFeatures.length > 0 ? businessFeatures : DEFAULT_SHARED_MODULE_SETTINGS.businessFeatures,
    happyCustomersTitle:
      normalizeText(settingsDoc?.sharedHappyCustomersTitle) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersTitle,
    instagramUserId: normalizeText(settingsDoc?.sharedInstagramUserId),
    instagramUsername,
    instagramProfileUrl:
      normalizeProfileUrl(settingsDoc?.sharedInstagramProfileUrl, instagramUsername) ||
      DEFAULT_SHARED_MODULE_SETTINGS.instagramProfileUrl,
  };
}

export function toPublicSharedModulesSettings(settingsDoc) {
  return buildBaseSharedSettings(settingsDoc);
}

export function toAdminSharedModulesSettings(settingsDoc) {
  const base = buildBaseSharedSettings(settingsDoc);
  return {
    ...base,
    instagramAccessToken: normalizeText(settingsDoc?.sharedInstagramAccessToken),
  };
}
