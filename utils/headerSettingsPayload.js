import { DEFAULT_HEADER_SETTINGS } from "@/config/header-settings-defaults";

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

function normalizeMenuChildren(items) {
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

function normalizeMenuItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      const label = normalizeText(item?.label);
      const href = normalizeHref(item?.href);
      const children = normalizeMenuChildren(item?.items);

      if (!label) {
        return null;
      }

      if (!href && children.length === 0) {
        return null;
      }

      return {
        label,
        href: href || "#",
        items: children,
      };
    })
    .filter(Boolean);
}

export function buildHeaderSettingsPayload(body) {
  const logoUrl = normalizeText(body?.logoUrl);
  const menu = normalizeMenuItems(body?.menu);
  const cartHref = normalizeHref(body?.cartHref);
  const accountHref = normalizeHref(body?.accountHref);

  if (!logoUrl) {
    return { error: "Logo URL is required." };
  }

  if (menu.length === 0) {
    return { error: "At least one menu item is required." };
  }

  return {
    value: {
      logo: logoUrl,
      headerMenu: menu,
      headerCartHref: cartHref || DEFAULT_HEADER_SETTINGS.cartHref,
      headerAccountHref: accountHref || DEFAULT_HEADER_SETTINGS.accountHref,
    },
  };
}

export function toPublicHeaderSettings(settingsDoc) {
  const logoUrl = normalizeText(settingsDoc?.logo) || DEFAULT_HEADER_SETTINGS.logoUrl;
  const menu = normalizeMenuItems(settingsDoc?.headerMenu);
  const cartHref = normalizeHref(settingsDoc?.headerCartHref) || DEFAULT_HEADER_SETTINGS.cartHref;
  const accountHref =
    normalizeHref(settingsDoc?.headerAccountHref) || DEFAULT_HEADER_SETTINGS.accountHref;

  return {
    logoUrl,
    menu: menu.length > 0 ? menu : DEFAULT_HEADER_SETTINGS.menu,
    cartHref,
    accountHref,
  };
}

