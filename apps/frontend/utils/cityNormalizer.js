/**
 * Canonical city for the `city` conversion custom variable.
 *
 * The CRM export carried 185 distinct city values across 562 leads, every one
 * of them free text typed into a checkout or lead form. Google segments custom
 * variables on exact string match, so "Bengaluru", "banglore" and "BLR" would
 * report as three unrelated cities and the segmentation would be worthless.
 *
 * Only the mappings below are real. Anything unrecognised is lowercased and
 * passed through untouched - inventing a canonical city for a value nobody
 * confirmed would push a guess into ad-platform reporting, which is worse than
 * a long tail of rare spellings.
 *
 * This file is duplicated verbatim in apps/frontend/utils/cityNormalizer.js.
 * See reports/FOLLOW-UP-shared-attribution-module.md - the two copies must stay
 * byte-identical until that refactor lands.
 */

export const UNKNOWN_CITY = "unknown";

/**
 * Reduce free text to a comparable form: lowercase, punctuation to spaces,
 * whitespace collapsed. "N.A." and "n/a" both become "n a"; "Noida Sector-62"
 * becomes "noida sector 62".
 */
function toComparable(value) {
  return String(value == null ? "" : value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Values that mean "this field was never filled in", not a place. */
const BLANK_EQUIVALENTS = new Set([
  "",
  "n a",
  "na",
  "nil",
  "none",
  "null",
  "undefined",
  "not known",
  "notknown",
  "not specified",
  "unknown",
]);

/**
 * Alias -> canonical. Keys are already in toComparable() form. Canonical names
 * map to themselves so a bare "delhi" resolves through the same lookup.
 */
const CITY_ALIASES = new Map([
  // Karnataka is here on explicit instruction: leads that typed the state
  // instead of the city are Bangalore in practice.
  ["bangalore", "bangalore"],
  ["bengaluru", "bangalore"],
  ["banglore", "bangalore"],
  ["bangaluru", "bangalore"],
  ["blr", "bangalore"],
  ["karnataka", "bangalore"],

  // Gautam Buddha Nagar is the district Noida and Greater Noida sit in, and is
  // what a customer writes when they give the district rather than the town.
  // Dadri is inside that same district. Noida Extension and G Noida West are
  // the same place under two names. All confirmed against real lead data, not
  // guessed - unmatched cities are left alone precisely so guesses stay out.
  ["noida", "noida"],
  ["greater noida", "noida"],
  ["noida extension", "noida"],
  ["g noida west", "noida"],
  ["gautam buddha nagar", "noida"],
  ["dadri", "noida"],

  ["gurgaon", "gurgaon"],
  ["gurugram", "gurgaon"],
  ["gurgoan", "gurgaon"],
  // Badshahpur is a Gurgaon locality.
  ["badshahpur", "gurgaon"],

  // Pitampura, Dwarka, Rohini, Ghazipur and North East Delhi are localities
  // within Delhi that leads entered as their city.
  ["delhi", "delhi"],
  ["new delhi", "delhi"],
  ["north east delhi", "delhi"],
  ["pitampura", "delhi"],
  ["dwarka", "delhi"],
  ["rohini", "delhi"],
  ["ghazipur", "delhi"],

  ["ghaziabad", "ghaziabad"],
  ["faridabad", "faridabad"],

  ["mumbai", "mumbai"],
  ["navi mumbai", "mumbai"],

  ["pune", "pune"],
  ["chennai", "chennai"],
  ["hyderabad", "hyderabad"],
  ["ahmedabad", "ahmedabad"],
  ["jaipur", "jaipur"],
  ["lucknow", "lucknow"],
]);

export const CANONICAL_CITIES = Object.freeze([...new Set(CITY_ALIASES.values())]);

/** Longest aliases first so "greater noida" is tested before "noida". */
const ALIAS_MATCHERS = [...CITY_ALIASES.keys()]
  .sort((a, b) => b.length - a.length)
  .map((alias) => ({
    alias,
    canonical: CITY_ALIASES.get(alias),
    // Whole-word match, so "noida" hits "noida sector 62" but never "xnoiday".
    pattern: new RegExp(`(?:^| )${alias.replace(/ /g, "\\s+")}(?:$| )`),
  }));

/**
 * Canonicalise a free-text city.
 *
 * Three passes, deliberately ordered from most to least certain:
 *   1. blank-equivalent  -> "unknown"
 *   2. exact alias match -> canonical
 *   3. whole-word alias inside a longer string ("Noida Sector 62") -> canonical,
 *      but ONLY when every alias found resolves to the same city. "Delhi
 *      Gurgaon" is genuinely ambiguous, so it falls through rather than
 *      silently picking one.
 *
 * Anything still unresolved is returned lowercased and trimmed, never guessed.
 * The return value is always a non-empty string - the custom variable is sent
 * on every conversion, so the field is never omitted.
 */
export function normalizeCityName(value) {
  const comparable = toComparable(value);
  if (BLANK_EQUIVALENTS.has(comparable)) {
    return UNKNOWN_CITY;
  }

  const exact = CITY_ALIASES.get(comparable);
  if (exact) {
    return exact;
  }

  const matched = new Set();
  for (const matcher of ALIAS_MATCHERS) {
    if (matcher.pattern.test(comparable)) {
      matched.add(matcher.canonical);
    }
  }
  if (matched.size === 1) {
    return [...matched][0];
  }

  return comparable;
}

/**
 * City for a CrmLead. location.city is the only city the schema actually
 * carries; there is no derived.city_normalized column in this codebase.
 */
export function resolveLeadCity(lead) {
  return normalizeCityName(lead?.location?.city);
}
