export const CUSTOMER_FEED_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export const CUSTOMER_FEED_MAX_FILE_BYTES = 2 * 1024 * 1024;

export const CUSTOMER_FEED_ADDRESS_MAX_LENGTH = 200;

/** Who the buyer was. Drives nothing on the public site yet — this is segmentation. */
export const CUSTOMER_FEED_TYPES = ["individual", "corporate"];

/**
 * Cities always offered in the admin dropdown, whether or not the data has any
 * rows for them yet. Delhi NCR plus Bangalore — the markets we actually run
 * landing pages for. Anything else present in the data is merged on top of this
 * list by the API, so an existing city never disappears from the picker.
 *
 * Noida and Greater Noida are, and must stay, separate entries: they are
 * different markets with different delivery tiers (see config/ncr-lp-content.js,
 * where Greater Noida is next-day and Noida is same-day).
 */
export const CUSTOMER_FEED_CITY_OPTIONS = [
  "Delhi",
  "New Delhi",
  "Noida",
  "Greater Noida",
  "Gurgaon",
  "Ghaziabad",
  "Faridabad",
  "Bangalore",
];

/**
 * Misspellings and run-together forms seen in the live data, mapped to the
 * canonical spelling. Keys are lowercased; the value is used verbatim.
 * Case-only variants ("noida", "NOIDA") need no entry — title-casing handles
 * those on its own.
 */
const CITY_ALIASES = {
  banglore: "Bangalore",
  bengaluru: "Bangalore",
  deihi: "Delhi",
  newdelhi: "New Delhi",
  gaziabad: "Ghaziabad",
  ghazabad: "Ghaziabad",
  ghaziabaad: "Ghaziabad",
  gurugram: "Gurgaon",
  barelliy: "Bareilly",
  hariyana: "Haryana",
  dwarika: "Dwarka",
};

/**
 * States and union territories that turned up in the city column. A state is not
 * a city, and guessing one from it would be inventing data — so the state moves
 * to the address and the city is left BLANK for a human to fill in.
 *
 * Deliberately absent, and do not add them: Delhi, Chandigarh and Puducherry.
 * All three are UTs on paper but the city name in practice, and Delhi is the
 * single largest city in this data — treating it as a state would blank ~150
 * rows and break the Delhi landing page's customer ranking.
 */
const STATE_NOT_CITY = new Set([
  "andhra pradesh",
  "arunachal pradesh",
  "assam",
  "bihar",
  "chhattisgarh",
  "goa",
  "gujarat",
  "haryana",
  "himachal pradesh",
  "jharkhand",
  "karnataka",
  "kerala",
  "madhya pradesh",
  "maharashtra",
  "manipur",
  "meghalaya",
  "mizoram",
  "nagaland",
  "odisha",
  "orissa",
  "punjab",
  "rajasthan",
  "sikkim",
  "tamil nadu",
  "telangana",
  "tripura",
  "uttar pradesh",
  "uttarakhand",
  "west bengal",
  "jammu and kashmir",
  "ladakh",
  "andaman and nicobar islands",
  "dadra and nagar haveli",
  "daman and diu",
  "lakshadweep",
]);

/**
 * Values that were typed into the city column but are localities, not cities.
 * Each resolves to the city it actually sits in, keeping the locality as the
 * address so no detail is lost.
 *
 * Deliberately absent: "greater noida". It is its own city, not a Noida
 * locality, and mapping it here would merge two markets we keep apart.
 */
const LOCALITY_TO_CITY = {
  dwarka: { city: "Delhi", address: "Dwarka" },
  dwarika: { city: "Delhi", address: "Dwarka" },
  janakpuri: { city: "Delhi", address: "Janakpuri" },
  "rajender nagar": { city: "Delhi", address: "Rajender Nagar" },
  "rajendar nagar": { city: "Delhi", address: "Rajender Nagar" },
  "rajendra nagar": { city: "Delhi", address: "Rajender Nagar" },
  vaishali: { city: "Ghaziabad", address: "Vaishali" },
  loni: { city: "Ghaziabad", address: "Loni" },
  indirapuram: { city: "Ghaziabad", address: "Indirapuram" },
  vasundhara: { city: "Ghaziabad", address: "Vasundhara" },
  kaushambi: { city: "Ghaziabad", address: "Kaushambi" },
  "noida phase 2": { city: "Noida", address: "Phase 2" },
};

export function normalizeText(value, { maxLength = 300 } = {}) {
  const stripped = String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!maxLength || stripped.length <= maxLength) {
    return stripped;
  }
  return stripped.slice(0, maxLength).trim();
}

export function normalizeInteger(value, fallback = 0) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return parsed;
}

export function normalizeStatus(value, fallback = "active") {
  const normalized = normalizeText(value, { maxLength: 20 }).toLowerCase();
  if (normalized === "active" || normalized === "inactive") {
    return normalized;
  }
  return fallback;
}

export function normalizeCustomerType(value, fallback = "individual") {
  const normalized = normalizeText(value, { maxLength: 20 }).toLowerCase();
  return CUSTOMER_FEED_TYPES.includes(normalized) ? normalized : fallback;
}

/**
 * Booleans arrive as real booleans over JSON but as the strings "true"/"false"
 * from a FormData post, and an absent checkbox arrives as nothing at all. All
 * three have to resolve without a missing field silently reading as `false`,
 * which is why the fallback is explicit rather than a bare `Boolean(value)`.
 */
export function normalizeBooleanFlag(value, fallback = false) {
  if (value === true || value === false) {
    return value;
  }
  const normalized = normalizeText(value, { maxLength: 10 }).toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }
  return fallback;
}

/** "new delhi" / "NEW DELHI" -> "New Delhi". Per word, so multi-word names keep both caps. */
function toTitleCase(value) {
  return String(value || "")
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Canonical city string: alias first, then first-letter-capital / rest-lower.
 *
 * This runs on read as well as on write, so the 1,200-odd rows already carrying
 * "noida", "New delhi" and "greater noida" render correctly without waiting for
 * a migration. The migration script then makes it durable in the database.
 */
export function normalizeCustomerCity(value, options) {
  const raw = normalizeText(value, options);
  if (!raw) {
    return "";
  }
  const alias = CITY_ALIASES[raw.toLowerCase()];
  if (alias) {
    return alias;
  }
  return toTitleCase(raw);
}

export function normalizeCustomerAddress(value) {
  return normalizeText(value, { maxLength: CUSTOMER_FEED_ADDRESS_MAX_LENGTH });
}

/**
 * Split a city input into a real city plus an address.
 *
 * Three outcomes:
 *   - a known locality  -> its real city, locality kept as the address
 *   - a state or UT     -> city BLANK, state kept as the address, for a human to
 *                          resolve. Never guessed: a state names dozens of cities.
 *   - anything else     -> canonicalised city, address untouched
 *
 * An explicit address always wins; the mapping only fills an empty one.
 *
 * @returns {{city: string, address: string, movedFromCity: boolean, isState: boolean}}
 */
export function resolveCityAndAddress(rawCity, rawAddress = "") {
  const address = normalizeCustomerAddress(rawAddress);
  const raw = normalizeText(rawCity, { maxLength: 120 });
  // Alias and case are resolved BEFORE either table is consulted, so a
  // misspelling is judged on what it means: "Hariyana" has to be recognised as
  // the state Haryana, not slip past as an unknown city.
  const city = normalizeCustomerCity(raw, { maxLength: 120 });
  const key = city.toLowerCase();

  const mapped = LOCALITY_TO_CITY[key] || LOCALITY_TO_CITY[raw.toLowerCase()];
  if (mapped) {
    return {
      city: mapped.city,
      address: address || mapped.address,
      movedFromCity: true,
      isState: false,
    };
  }

  if (STATE_NOT_CITY.has(key)) {
    return {
      city: "",
      address: address || city,
      movedFromCity: true,
      isState: true,
    };
  }

  return { city, address, movedFromCity: false, isState: false };
}

export function normalizeInstagramUrl(value) {
  const url = normalizeText(value, { maxLength: 600 });
  if (!url) {
    return "";
  }
  if (!/^https?:\/\/(www\.)?instagram\.com\/[^\s]+$/i.test(url)) {
    return null;
  }
  return url;
}

export function buildCustomerFeedAltText({ customerName, city, laptopModel, fallbackCaption }) {
  const name = normalizeText(customerName, { maxLength: 120 });
  const location = normalizeCustomerCity(city, { maxLength: 120 });
  const model = normalizeText(laptopModel, { maxLength: 160 });
  const caption = normalizeText(fallbackCaption, { maxLength: 220 });

  if (name && location && model) {
    return `${name} from ${location} with refurbished ${model} laptop from LaptopEx`;
  }
  if (location && model) {
    return `Happy customer in ${location} with refurbished ${model} laptop from LaptopEx`;
  }
  if (model) {
    return `Happy LaptopEx customer with refurbished ${model} laptop`;
  }
  if (caption) {
    return caption;
  }
  return "Happy LaptopEx customer with refurbished business laptop";
}
