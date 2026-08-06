export const DEFAULT_LEAD_REGION_KEY = "default";

export const LEAD_REGION_OPTIONS = [
  { key: "north", label: "North India" },
  { key: "south", label: "South India" },
  { key: "west", label: "West India" },
  { key: "east", label: "East India" },
  { key: DEFAULT_LEAD_REGION_KEY, label: "Default / Unknown" },
];

const STATE_TO_REGION = {
  "andaman and nicobar islands": "east",
  "andhra pradesh": "south",
  "arunachal pradesh": "east",
  assam: "east",
  bihar: "east",
  chandigarh: "north",
  chhattisgarh: "west",
  "dadra and nagar haveli": "west",
  "dadra and nagar haveli and daman and diu": "west",
  "daman and diu": "west",
  delhi: "north",
  goa: "west",
  gujarat: "west",
  haryana: "north",
  "himachal pradesh": "north",
  "jammu and kashmir": "north",
  jharkhand: "east",
  karnataka: "south",
  kerala: "south",
  ladakh: "north",
  lakshadweep: "south",
  "madhya pradesh": "west",
  maharashtra: "west",
  manipur: "east",
  meghalaya: "east",
  mizoram: "east",
  nagaland: "east",
  odisha: "east",
  orissa: "east",
  puducherry: "south",
  pondicherry: "south",
  punjab: "north",
  rajasthan: "west",
  sikkim: "east",
  "tamil nadu": "south",
  telangana: "south",
  tripura: "east",
  "uttar pradesh": "north",
  uttarakhand: "north",
  "west bengal": "east",
};

const CITY_TO_REGION = {
  agra: "north",
  ahmedabad: "west",
  amritsar: "north",
  amravati: "west",
  bangalore: "south",
  bengaluru: "south",
  bhilai: "west",
  bhopal: "west",
  bhubaneswar: "east",
  bilaspur: "west",
  chandigarh: "north",
  chennai: "south",
  coimbatore: "south",
  cuttack: "east",
  dehradun: "north",
  delhi: "north",
  dhanbad: "east",
  faridabad: "north",
  ghaziabad: "north",
  goa: "west",
  greaternoida: "north",
  greater_noida: "north",
  guntur: "south",
  gurgaon: "north",
  gurugram: "north",
  guwahati: "east",
  gwalior: "west",
  haridwar: "north",
  howrah: "east",
  hyderabad: "south",
  indore: "west",
  jaipur: "west",
  jalandhar: "north",
  jamshedpur: "east",
  jodhpur: "west",
  kanpur: "north",
  kochi: "south",
  kolkata: "east",
  kota: "west",
  lucknow: "north",
  ludhiana: "north",
  madurai: "south",
  mangalore: "south",
  mohali: "north",
  mumbai: "west",
  mysuru: "south",
  nagpur: "west",
  nashik: "west",
  noida: "north",
  panaji: "west",
  panipat: "north",
  patna: "east",
  pune: "west",
  raipur: "west",
  rajkot: "west",
  ranchi: "east",
  rohtak: "north",
  secunderabad: "south",
  shimla: "north",
  siliguri: "east",
  srinagar: "north",
  surat: "west",
  thiruvananthapuram: "south",
  tirupati: "south",
  udaipur: "west",
  vadodara: "west",
  vijayawada: "south",
  visakhapatnam: "south",
  warangal: "south",
};

const REGION_KEY_SET = new Set(LEAD_REGION_OPTIONS.map((region) => region.key));

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function normalizeLookupKey(value) {
  return normalizeText(value).toLowerCase();
}

function normalizeCityLookupKey(value) {
  return normalizeLookupKey(value).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function normalizeLeadRegionKey(value) {
  const key = normalizeLookupKey(value);
  return REGION_KEY_SET.has(key) ? key : DEFAULT_LEAD_REGION_KEY;
}

export function getLeadRegionLabel(value) {
  const key = normalizeLeadRegionKey(value);
  return LEAD_REGION_OPTIONS.find((region) => region.key === key)?.label || "Default / Unknown";
}

export function resolveLeadRegionFromLocation(location = {}) {
  const state = normalizeLookupKey(location?.state || location?.region);
  if (state && STATE_TO_REGION[state]) {
    return STATE_TO_REGION[state];
  }

  const cityKey = normalizeCityLookupKey(location?.city);
  if (cityKey && CITY_TO_REGION[cityKey]) {
    return CITY_TO_REGION[cityKey];
  }

  return DEFAULT_LEAD_REGION_KEY;
}
