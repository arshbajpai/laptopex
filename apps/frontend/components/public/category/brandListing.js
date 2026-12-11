import { getSiteUrl } from "@/utils/seo";

const assets = "/lp/second-hand-laptop-bangalore/hero-";
const brands = {
  "lenovo-second-hand-laptop": {
    key: "lenovo",
    image: assets + "lenovo-thinkpad-windows-cutout.webp",
    alt: "Open Lenovo ThinkPad laptop with Windows desktop",
  },
  "dell-second-hand-laptop": {
    key: "dell",
    image: assets + "dell-business-laptop-city-cutout.webp",
    alt: "Open Dell business laptop with a city skyline on screen",
  },
  "hp-second-hand-laptop": {
    key: "hp",
    image: assets + "hp-elitebook-windows-cutout.webp",
    alt: "Open HP EliteBook laptop with Windows desktop",
  },
};

export function listingBrand(slug) {
  return Object.hasOwn(brands, slug) ? brands[slug] : null;
}

const filterKeys = new Set(["brand", "search", "processor", "ram", "storage", "priceMin", "priceMax"]);
export function listingLocation(slug, params = {}) {
  const site = getSiteUrl().replace(/\/+$/, "");
  const root = site + "/" + slug + "/";
  const page = String(params?.page ?? "1");
  const validPage = /^[1-9]\d*$/.test(page) && Number.isSafeInteger(Number(page));
  const filtered = Object.entries(params ?? {}).some(
    ([key, value]) =>
      String(value ?? "").trim() &&
      (filterKeys.has(key) || key.startsWith("attr_") || (key === "sort" && value !== "newest")),
  );
  return {
    canonical: !filtered && validPage && page !== "1" ? root + "?page=" + page : root,
    noindex: filtered || !validPage,
    site,
  };
}

// Keep category copy and admin indexing choices. Each unfiltered page is independently crawlable.
export function brandMetadata(metadata, slug, params) {
  const brand = listingBrand(slug);
  if (!brand) return metadata;
  const { canonical, noindex, site } = listingLocation(slug, params);
  const image = site + brand.image;
  const og = metadata.openGraph || {};
  return {
    ...metadata,
    alternates: { ...metadata.alternates, canonical },
    robots: metadata.robots?.index === false ? metadata.robots : { index: !noindex, follow: true },
    openGraph: {
      ...og,
      url: canonical,
      images: [{ url: image, alt: brand.alt, width: 1254, height: 1254 }],
    },
    twitter: {
      ...metadata.twitter,
      card: "summary_large_image",
      title: og.title,
      description: og.description,
      images: [image],
    },
  };
}

export function cleanListingUrl(basePath, values) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (!value || (key === "sort" && value === "newest") || (key === "page" && Number(value) === 1))
      continue;
    params.set(key, String(value));
  }
  return basePath + (params.size ? "?" + params : "");
}
