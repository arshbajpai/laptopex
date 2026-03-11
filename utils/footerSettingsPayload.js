import { DEFAULT_FOOTER_SETTINGS } from "@/config/footer-settings-defaults";

const REQUIRED_COMPANY_POLICY_LINKS = [
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms & Conditions", href: "/terms-conditions" },
  { label: "Shipping Policy", href: "/shipping-policy" },
];

const REQUIRED_BOTTOM_POLICY_LINKS = [
  { label: "Terms", href: "/terms-conditions" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Shipping Policy", href: "/shipping-policy" },
];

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
  const input = normalizeText(value);
  if (!input) {
    return "";
  }

  if (/^https?:\/\//i.test(input)) {
    return input;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(input)) {
    return `https://${input}`;
  }

  return "";
}

function normalizeLinkItems(items) {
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

function normalizeFooterColumns(columns) {
  if (!Array.isArray(columns)) {
    return [];
  }

  return columns
    .map((column) => {
      const title = normalizeText(column?.title);
      const links = normalizeLinkItems(column?.links);

      if (!title || links.length === 0) {
        return null;
      }

      return { title, links };
    })
    .filter(Boolean);
}

function normalizeOfficeBlocks(blocks) {
  if (!Array.isArray(blocks)) {
    return [];
  }

  return blocks
    .map((block) => {
      const title = normalizeText(block?.title);
      const address = normalizeText(block?.address);
      const mapLink = normalizeUrl(block?.mapLink);

      if (!title || !address) {
        return null;
      }

      return { title, address, mapLink };
    })
    .filter(Boolean);
}

function mergeRequiredLinks(links, requiredLinks) {
  const normalizedLinks = normalizeLinkItems(links);
  const hrefSet = new Set(normalizedLinks.map((item) => item.href));
  const extras = requiredLinks.filter((item) => !hrefSet.has(item.href));
  return [...normalizedLinks, ...extras];
}

function ensureRequiredCompanyPolicyLinks(columns) {
  if (!Array.isArray(columns) || columns.length === 0) {
    return [];
  }

  const nextColumns = columns.map((column) => ({
    title: column.title,
    links: normalizeLinkItems(column.links),
  }));

  const companyColumnIndex = nextColumns.findIndex((column) =>
    /company/i.test(column?.title || ""),
  );
  const targetIndex = companyColumnIndex >= 0 ? companyColumnIndex : 0;

  nextColumns[targetIndex] = {
    ...nextColumns[targetIndex],
    links: mergeRequiredLinks(nextColumns[targetIndex].links, REQUIRED_COMPANY_POLICY_LINKS),
  };

  return nextColumns;
}

export function buildFooterSettingsPayload(body) {
  const logoUrl = normalizeText(body?.logoUrl);
  const backgroundImage = normalizeText(body?.backgroundImage);
  const officeBlocks = normalizeOfficeBlocks(body?.officeBlocks);
  const registeredOfficeLabel = normalizeText(body?.registeredOfficeLabel);
  const registeredOfficeText = normalizeText(body?.registeredOfficeText);
  const columns = normalizeFooterColumns(body?.columns);
  const supportTitle = normalizeText(body?.supportTitle);
  const supportEmail = normalizeText(body?.supportEmail);
  const supportPhone = normalizeText(body?.supportPhone);
  const legalDescription = normalizeText(body?.legalDescription);
  const gstLabel = normalizeText(body?.gstLabel);
  const gstNumber = normalizeText(body?.gstNumber);
  const policyPrefix = normalizeText(body?.policyPrefix);
  const policyLinks = normalizeLinkItems(body?.policyLinks);
  const policySuffix = normalizeText(body?.policySuffix);
  const copyrightText = normalizeText(body?.copyrightText);

  if (!logoUrl) {
    return { error: "Footer logo URL is required." };
  }

  if (officeBlocks.length === 0) {
    return { error: "Add at least one office block." };
  }

  if (columns.length === 0) {
    return { error: "Add at least one footer menu column with links." };
  }

  return {
    value: {
      footerLogoUrl: logoUrl,
      footerBackgroundImage: backgroundImage || DEFAULT_FOOTER_SETTINGS.backgroundImage,
      footerOfficeBlocks: officeBlocks,
      footerRegisteredOfficeLabel:
        registeredOfficeLabel || DEFAULT_FOOTER_SETTINGS.registeredOfficeLabel,
      footerRegisteredOfficeText:
        registeredOfficeText || DEFAULT_FOOTER_SETTINGS.registeredOfficeText,
      footerColumns: ensureRequiredCompanyPolicyLinks(columns),
      footerSupportTitle: supportTitle || DEFAULT_FOOTER_SETTINGS.supportTitle,
      footerSupportEmail: supportEmail || DEFAULT_FOOTER_SETTINGS.supportEmail,
      footerSupportPhone: supportPhone || DEFAULT_FOOTER_SETTINGS.supportPhone,
      footerLegalDescription: legalDescription || DEFAULT_FOOTER_SETTINGS.legalDescription,
      footerGstLabel: gstLabel || DEFAULT_FOOTER_SETTINGS.gstLabel,
      footerGstNumber: gstNumber || DEFAULT_FOOTER_SETTINGS.gstNumber,
      footerPolicyPrefix: policyPrefix || DEFAULT_FOOTER_SETTINGS.policyPrefix,
      footerPolicyLinks:
        policyLinks.length > 0
          ? mergeRequiredLinks(policyLinks, REQUIRED_BOTTOM_POLICY_LINKS)
          : mergeRequiredLinks(
              DEFAULT_FOOTER_SETTINGS.policyLinks,
              REQUIRED_BOTTOM_POLICY_LINKS,
            ),
      footerPolicySuffix: policySuffix || DEFAULT_FOOTER_SETTINGS.policySuffix,
      footerCopyrightText: copyrightText || DEFAULT_FOOTER_SETTINGS.copyrightText,
    },
  };
}

export function toPublicFooterSettings(settingsDoc) {
  const officeBlocks = normalizeOfficeBlocks(settingsDoc?.footerOfficeBlocks);
  const columns = normalizeFooterColumns(settingsDoc?.footerColumns);
  const policyLinks = normalizeLinkItems(settingsDoc?.footerPolicyLinks);

  return {
    logoUrl: normalizeText(settingsDoc?.footerLogoUrl) || DEFAULT_FOOTER_SETTINGS.logoUrl,
    backgroundImage:
      normalizeText(settingsDoc?.footerBackgroundImage) || DEFAULT_FOOTER_SETTINGS.backgroundImage,
    officeBlocks: officeBlocks.length > 0 ? officeBlocks : DEFAULT_FOOTER_SETTINGS.officeBlocks,
    registeredOfficeLabel:
      normalizeText(settingsDoc?.footerRegisteredOfficeLabel) ||
      DEFAULT_FOOTER_SETTINGS.registeredOfficeLabel,
    registeredOfficeText:
      normalizeText(settingsDoc?.footerRegisteredOfficeText) ||
      DEFAULT_FOOTER_SETTINGS.registeredOfficeText,
    columns: ensureRequiredCompanyPolicyLinks(
      columns.length > 0 ? columns : DEFAULT_FOOTER_SETTINGS.columns,
    ),
    supportTitle:
      normalizeText(settingsDoc?.footerSupportTitle) || DEFAULT_FOOTER_SETTINGS.supportTitle,
    supportEmail:
      normalizeText(settingsDoc?.footerSupportEmail) || DEFAULT_FOOTER_SETTINGS.supportEmail,
    supportPhone:
      normalizeText(settingsDoc?.footerSupportPhone) || DEFAULT_FOOTER_SETTINGS.supportPhone,
    legalDescription:
      normalizeText(settingsDoc?.footerLegalDescription) || DEFAULT_FOOTER_SETTINGS.legalDescription,
    gstLabel: normalizeText(settingsDoc?.footerGstLabel) || DEFAULT_FOOTER_SETTINGS.gstLabel,
    gstNumber: normalizeText(settingsDoc?.footerGstNumber) || DEFAULT_FOOTER_SETTINGS.gstNumber,
    policyPrefix:
      normalizeText(settingsDoc?.footerPolicyPrefix) || DEFAULT_FOOTER_SETTINGS.policyPrefix,
    policyLinks: mergeRequiredLinks(
      policyLinks.length > 0 ? policyLinks : DEFAULT_FOOTER_SETTINGS.policyLinks,
      REQUIRED_BOTTOM_POLICY_LINKS,
    ),
    policySuffix:
      normalizeText(settingsDoc?.footerPolicySuffix) || DEFAULT_FOOTER_SETTINGS.policySuffix,
    copyrightText:
      normalizeText(settingsDoc?.footerCopyrightText) || DEFAULT_FOOTER_SETTINGS.copyrightText,
  };
}
