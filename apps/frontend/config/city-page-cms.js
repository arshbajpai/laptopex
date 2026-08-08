import { CITY_TEMPLATE_KEYS, STATIC_CITY_PAGES } from "@/config/city-pages-static";

export const CITY_PAGE_TEMPLATE_IDS = {
  CITY_1: "city_1",
  CITY_2: "city_2",
  CITY_3: "city_3",
  CITY_4: "city_4",
  CITY_5: "city_5",
};

export const CITY_PAGE_TEMPLATE_OPTIONS = [
  {
    id: CITY_PAGE_TEMPLATE_IDS.CITY_1,
    // A7: Gurgaon moved to Template 5. This template no longer describes any
    // live page — it is the legacy sales layout, kept for the existing draft row
    // and as a seed. `sourceSlug` still points at the Gurgaon STATIC entry in
    // city-pages-static.js, which is a config fixture, not the live DB row.
    label: "City Template 1 (Legacy Sales)",
    sourceSlug: "second-hand-laptop-in-gurgaon",
    rendererTemplateKey: CITY_TEMPLATE_KEYS.SALES_V1,
  },
  {
    id: CITY_PAGE_TEMPLATE_IDS.CITY_2,
    label: "City Template 2 (Amravati Style)",
    sourceSlug: "second-hand-laptop-in-amravati",
    rendererTemplateKey: CITY_TEMPLATE_KEYS.SALES_V2,
  },
  {
    id: CITY_PAGE_TEMPLATE_IDS.CITY_3,
    label: "City Template 3 (Bangalore LP Style)",
    sourceSlug: "second-hand-laptop-in-bangalore",
    rendererTemplateKey: CITY_TEMPLATE_KEYS.BANGALORE_LP,
  },
  {
    // Noida-only. The copy is specific to the Sector 3 office (workshop story,
    // sector-level delivery tiers, local price floor), so cloning it onto another
    // city produces factually wrong claims even after city-name replacement.
    id: CITY_PAGE_TEMPLATE_IDS.CITY_4,
    label: "City Template 4 (Noida Style)",
    sourceSlug: "second-hand-laptop-in-noida",
    rendererTemplateKey: CITY_TEMPLATE_KEYS.NOIDA_LP,
    cityLocked: "Noida",
  },
  {
    // Gurgaon-only. The copy is specific to the Sector 47 Experience Center
    // (walk-in hours, the 2 PM delivery cutoff, measured road distances from
    // Sector 47), so cloning it onto another city produces factually wrong
    // claims even after city-name replacement.
    id: CITY_PAGE_TEMPLATE_IDS.CITY_5,
    label: "City Template 5 (Gurgaon Style)",
    sourceSlug: "second-hand-laptop-in-gurgaon",
    rendererTemplateKey: CITY_TEMPLATE_KEYS.GURGAON_LP,
    cityLocked: "Gurgaon",
  },
];

const TEMPLATE_OPTION_BY_ID = Object.fromEntries(
  CITY_PAGE_TEMPLATE_OPTIONS.map((option) => [option.id, option]),
);

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function replaceCityTokensInString(value, sourceCityName, targetCityName) {
  if (typeof value !== "string") {
    return value;
  }

  const pairs = [
    [sourceCityName, targetCityName],
    [sourceCityName.toUpperCase(), targetCityName.toUpperCase()],
    [sourceCityName.toLowerCase(), targetCityName.toLowerCase()],
  ];

  return pairs.reduce((current, [from, to]) => current.split(from).join(to), value);
}

function deepReplaceCityTokens(value, sourceCityName, targetCityName) {
  if (Array.isArray(value)) {
    return value.map((item) => deepReplaceCityTokens(item, sourceCityName, targetCityName));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        deepReplaceCityTokens(item, sourceCityName, targetCityName),
      ]),
    );
  }

  return replaceCityTokensInString(value, sourceCityName, targetCityName);
}

export function getCityPageTemplateOptionById(templateId) {
  return TEMPLATE_OPTION_BY_ID[templateId] || null;
}

export function getRendererTemplateKeyByTemplateId(templateId) {
  return TEMPLATE_OPTION_BY_ID[templateId]?.rendererTemplateKey || null;
}

export function buildCityPageDefaultsByTemplateId(templateId, cityName) {
  const option = getCityPageTemplateOptionById(templateId);
  if (!option) {
    return null;
  }

  const sourcePage = STATIC_CITY_PAGES[option.sourceSlug];
  if (!sourcePage) {
    return null;
  }

  const sourceCityName = sourcePage.cityName || "City";
  const targetCityName = cityName || sourceCityName;
  const cloned = deepClone(sourcePage);
  const replaced = deepReplaceCityTokens(cloned, sourceCityName, targetCityName);

  return {
    datasets: replaced.datasets || {},
    content: replaced.content || {},
    happyCustomersPriorityCity: replaced.happyCustomersPriorityCity || null,
    seo: {
      metaTitle: replaced.seo?.metaTitle || "",
      metaDescription: replaced.seo?.metaDescription || "",
      canonical: "",
      index: true,
    },
    templateKey: option.rendererTemplateKey,
  };
}

