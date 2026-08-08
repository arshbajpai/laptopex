/**
 * Pre-publish QA for a city page (Part 10 of the build brief), as an executable
 * gate rather than a checklist someone remembers to read.
 *
 *   node scripts/qa-city-page.cjs second-hand-laptop-in-gurgaon
 *   node scripts/qa-city-page.cjs second-hand-laptop-in-noida --base http://localhost:3111
 *
 * Parameterised by slug so it runs on every future city page. It fetches the
 * rendered HTML, extracts every JSON-LD block, and asserts against BOTH the DOM
 * and the graph — a schema that disagrees with the page is the failure mode this
 * exists to catch.
 *
 * It also reads SOURCE files. Some gates are deliberately invisible to a
 * visitor: TODO(inspection-verify) lives in a code comment precisely so nothing
 * reaches the page, which means grepping only the HTML would silently pass.
 */

const fs = require("fs");
const path = require("path");

const APP_DIR = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const SLUG = args.find((arg) => !arg.startsWith("--")) || "second-hand-laptop-in-gurgaon";
const baseIndex = args.indexOf("--base");
const BASE = baseIndex !== -1 ? args[baseIndex + 1] : "http://localhost:3111";
const URL_UNDER_TEST = `${BASE.replace(/\/+$/, "")}/${SLUG}/`;

const results = [];
const pass = (label, detail = "") => results.push({ ok: true, label, detail });
const fail = (label, detail = "") => results.push({ ok: false, label, detail });
const check = (ok, label, detail = "") => (ok ? pass(label, detail) : fail(label, detail));

/* ------------------------------- page rules ------------------------------- */
/**
 * Per-city expectations. Everything city-specific lives here so the universal
 * checks below stay universal.
 *
 * This matters more than it looks: an earlier version hardcoded Gurgaon's rules
 * (15 FAQs, 60-150 word answers, one Noida mention, Gurgaon's required links)
 * and applied them to every page. Run against Noida it reported four failures
 * that were all correct-by-design, which is how a gate stops being read.
 *
 * A city with no entry gets the universal checks only.
 */
const PAGE_RULES = {
  "second-hand-laptop-in-gurgaon": {
    // Brief 1.9: Noida may be referenced exactly once, in the inspection block.
    cityAllowance: { Noida: 1 },
    faqCount: 15,
    faqWords: { min: 60, max: 150 },
    store: {
      geo: [28.4250651, 77.0404034],
      addressRegion: "Haryana",
      openingHours: "Mo-Sa 11:00-19:30",
    },
    requiredLinks: [
      "/3-year-warranty/",
      "/20-day-return-policy/",
      "/all-india-service-center/",
      "/pay-after-delivery/",
      "/why-buy-refurbished-laptop/",
      "/corporates/",
      "/store/",
      "/laptop-under-15000/",
      "/laptop-under-20000/",
      "/laptop-under-25000/",
      "/laptop-under-30000/",
      "/dell-second-hand-laptop/",
      "/hp-second-hand-laptop/",
      "/lenovo-second-hand-laptop/",
    ],
    sourceGates: [
      {
        file: "config/gurgaon-page-content.js",
        rx: /TODO\(inspection-verify\)/,
        label: "inspection list signed off by the technical team",
        detail: "TODO(inspection-verify) still present — draft is unverified (brief 15.3b)",
      },
      {
        file: "config/gurgaon-page-content.js",
        rx: /TODO\(gurgaon-client-logos\)/,
        label: "corporate client logos confirmed",
        detail: "TODO(gurgaon-client-logos) still present — Sales has not confirmed (brief 15.3c)",
      },
    ],
  },

  "second-hand-laptop-in-noida": {
    cityAllowance: { Noida: Infinity, "Greater Noida": Infinity },
    faqCount: 14,
    // KNOWN GAP, not a regression: Noida's answers run 24-45 words, which the
    // Gurgaon brief cites as too short for AI engines to quote. Left unenforced
    // here so the gate reports truth rather than noise; raise it to
    // { min: 60, max: 150 } when the Noida answers are rewritten.
    faqWords: null,
    store: { addressRegion: "Uttar Pradesh", openingHours: "Mo-Sa 10:00-19:00" },
    requiredLinks: ["/3-year-warranty/", "/20-day-return-policy/", "/pay-after-delivery/"],
    sourceGates: [],
  },
};

const DEFAULT_RULES = {
  cityAllowance: {},
  faqCount: null,
  faqWords: null,
  store: {},
  requiredLinks: [],
  sourceGates: [],
};

const RULES = { ...DEFAULT_RULES, ...(PAGE_RULES[SLUG] || {}) };

// The city this page is FOR is always allowed; every other city is the concern.
const THIS_CITY = /gurgaon/i.test(SLUG)
  ? ["Gurgaon", "Gurugram", "Manesar"]
  : [SLUG.replace("second-hand-laptop-in-", "").replace(/-/g, " ")];

/* ------------------------------ content greps ----------------------------- */
// Manesar and Faridabad are permitted. Noida is permitted EXACTLY ONCE (the
// inspection section) — this counts occurrences, because a second mention is the
// failure, not the first.
const OTHER_CITIES = ["Noida", "Bangalore", "Bengaluru", "Delhi", "Ghaziabad", "Hyderabad", "Mumbai", "Pune", "Amravati", "Faridabad"]
  .filter((city) => !THIS_CITY.some((own) => own.toLowerCase() === city.toLowerCase()));

const CONTENT_GREPS = [
  ...OTHER_CITIES.map((city) => ({
    label: `cross-city: ${city}${RULES.cityAllowance[city] ? ` (max ${RULES.cityAllowance[city]})` : ""}`,
    rx: new RegExp(`\\b${city}\\b`, "gi"),
    max: RULES.cityAllowance[city] ?? 0,
  })),
  { label: "no repeating-digit phone number", rx: /9{6,}/g, max: 0 },
  { label: "no unresolved {city} token", rx: /\{city\}/gi, max: 0 },
  { label: 'no "best deals in Delhi"', rx: /best deals in Delhi/gi, max: 0 },
  { label: "no 4.9 rating (that is Bangalore's)", rx: /\b4\.9\b/g, max: 0 },
  { label: "no known typos", rx: /Refurbishded|Gurgoan|Gurugam/gi, max: 0 },
  { label: "no TODO sentinel rendered", rx: /TODO\(/g, max: 0 },
  { label: "no Bangalore asset path", rx: /lp\/second-hand-laptop-bangalore/g, max: 0 },
  // Brief 15.3b: no count until the list is signed off and the number matches
  // the items shown. Catches "42 examinations", "50-point inspection", "30 checks".
  { label: "no published inspection count", rx: /\b\d{1,3}[\s-]?(point|checks?|examinations?)\b/gi, max: 0 },
];



/* --------------------------------- helpers -------------------------------- */

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&rsquo;/gi, "'")
    .replace(/&minus;/gi, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The page BODY — everything inside <main>.
 *
 * Part 2.5 check 3 and Part 10 both scope the cross-city grep to the body, and
 * they have to: the sitewide header carries a city dropdown (Noida, Delhi,
 * Bangalore, Hyderabad) and the footer carries the full NAP block ("Head
 * Office: … Noida", "Bangalore Office: … Bengaluru", "Reg Office: Noida |
 * Gurgaon | Bangalore"). Those are identical on all 115 city pages and on the
 * homepage — they are chrome, not page content, and are not what the
 * doorway-safety contract is about.
 *
 * Grepping the whole document instead flags every city page as a cross-city
 * violation, which is a false positive that trains people to ignore the gate.
 */
function extractBody(html) {
  const start = html.search(/<main[\s>]/i);
  if (start === -1) {
    return html;
  }
  const end = html.lastIndexOf("</main>");
  return end > start ? html.slice(start, end) : html.slice(start);
}

function extractJsonLd(html) {
  const blocks = [];
  const rx = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = rx.exec(html)) !== null) {
    try {
      blocks.push(JSON.parse(match[1].trim()));
    } catch (error) {
      fail("JSON-LD parses", `a ld+json block is not valid JSON: ${error.message}`);
    }
  }
  return blocks;
}

function flattenGraph(blocks) {
  const nodes = [];
  for (const block of blocks) {
    if (Array.isArray(block["@graph"])) {
      nodes.push(...block["@graph"]);
    } else {
      nodes.push(block);
    }
  }
  return nodes;
}

const typeOf = (node) => (Array.isArray(node?.["@type"]) ? node["@type"] : [node?.["@type"]]);
const isType = (node, type) => typeOf(node).includes(type);
const wordCount = (text) => String(text || "").trim().split(/\s+/).filter(Boolean).length;

/* ---------------------------------- main ---------------------------------- */

async function main() {
  console.log(`\nQA — ${URL_UNDER_TEST}\n${"=".repeat(78)}`);

  for (const gate of RULES.sourceGates) {
    const filePath = path.join(APP_DIR, gate.file);
    if (!fs.existsSync(filePath)) continue;
    check(!gate.rx.test(fs.readFileSync(filePath, "utf8")), gate.label, gate.detail);
  }

  /* ---------------------------- icon registry ---------------------------- */
  // components/shared/FaIcon.jsx is a curated allowlist: an unregistered name
  // renders NOTHING, and inside a fixed-width grid column it also collapses the
  // adjacent text to one word per line. Both failures are silent in production,
  // so the two lists are cross-checked here.
  try {
    const faSource = fs.readFileSync(path.join(APP_DIR, "components/shared/FaIcon.jsx"), "utf8");
    const registered = new Set([...faSource.matchAll(/"(fa-[a-z0-9-]+)":/g)].map((m) => m[1]));
    const configFiles = fs
      .readdirSync(path.join(APP_DIR, "config"))
      .filter((name) => name.endsWith(".js"))
      .map((name) => path.join(APP_DIR, "config", name));
    const templateFile = path.join(APP_DIR, "components/public/lp/NcrCityLandingTemplate.jsx");
    const unregistered = new Map();
    for (const file of [...configFiles, templateFile]) {
      const source = fs.readFileSync(file, "utf8");
      const names = [
        ...[...source.matchAll(/["'`](fa-[a-z0-9-]+)["'` ]/g)].map((m) => m[1]),
        ...[...source.matchAll(/fa-solid (fa-[a-z0-9-]+)/g)].map((m) => m[1]),
      ];
      for (const name of names) {
        if (["fa-solid", "fa-regular", "fa-brands"].includes(name)) continue;
        if (registered.has(name)) continue;
        if (!unregistered.has(name)) unregistered.set(name, new Set());
        unregistered.get(name).add(path.basename(file));
      }
    }
    check(
      unregistered.size === 0,
      "every fa-* icon name is registered in FaIcon",
      [...unregistered.entries()].map(([n, f]) => `${n} (${[...f].join(", ")})`).join("; "),
    );
  } catch (error) {
    fail("icon registry cross-check ran", error.message);
  }

  let html;
  try {
    const response = await fetch(URL_UNDER_TEST, { redirect: "follow" });
    check(response.status === 200, "page returns 200", `got ${response.status}`);
    html = await response.text();
  } catch (error) {
    console.error(`\nCould not fetch ${URL_UNDER_TEST}: ${error.message}`);
    console.error("Start the server first, or pass --base <url>.\n");
    process.exit(2);
  }

  const bodyHtml = extractBody(html);
  const text = stripTags(bodyHtml);

  for (const grep of CONTENT_GREPS) {
    const hits = text.match(grep.rx) || [];
    check(
      hits.length <= grep.max,
      grep.label,
      hits.length > grep.max ? `${hits.length} occurrence(s): ${[...new Set(hits)].slice(0, 5).join(", ")}` : "",
    );
  }

  // The sales WhatsApp number is legitimate on product cards and enquiry CTAs and
  // illegitimate in any NAP or schema context. Scope the check rather than
  // banning the string outright, or every product grid fails.
  const jsonLdRaw = (html.match(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []).join(" ");
  check(!jsonLdRaw.includes("7983990134"), "sales WhatsApp number absent from schema");

  /* ------------------------------ headings ------------------------------- */
  const h1s = html.match(/<h1[\s>]/gi) || [];
  check(h1s.length === 1, "exactly one <h1>", `found ${h1s.length}`);

  /* -------------------------------- head --------------------------------- */
  const canonical = (html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || [])[1];
  check(
    canonical === `https://www.laptopex.com/${SLUG}/`,
    "canonical is self-referencing with a trailing slash",
    `got ${canonical || "(none)"}`,
  );
  const robots = (html.match(/<meta[^>]*name=["']robots["'][^>]*content=["']([^"']+)["']/i) || [])[1] || "";
  check(/index/i.test(robots) && !/noindex/i.test(robots), "robots is index, follow", `got "${robots}"`);

  /* -------------------------------- images ------------------------------- */
  const imgs = html.match(/<img[^>]*>/gi) || [];
  const missingAlt = imgs.filter((tag) => !/\salt=/i.test(tag));
  check(missingAlt.length === 0, "every <img> has an alt attribute", `${missingAlt.length} missing`);

  /* -------------------------------- schema ------------------------------- */
  const nodes = flattenGraph(extractJsonLd(html));
  check(nodes.length > 0, "JSON-LD present", "no ld+json blocks found");

  const itemLists = nodes.filter((node) => isType(node, "ItemList"));
  // The #HappyCustomers ImageObject list is a separate, permitted list.
  const productLists = itemLists.filter(
    (node) => !/happy/i.test(node?.name || "") && !(node.itemListElement || []).some((item) => item?.item?.["@type"] === "ImageObject"),
  );
  check(productLists.length === 1, "exactly one product ItemList", `found ${productLists.length}`);

  if (productLists[0]) {
    const urls = (productLists[0].itemListElement || []).map((item) => item.url);
    check(
      new Set(urls).size === urls.length,
      "no duplicate ListItem in the product ItemList",
      `${urls.length} items, ${new Set(urls).size} unique`,
    );
    const positions = (productLists[0].itemListElement || []).map((item) => item.position);
    check(
      positions.every((value, index) => value === index + 1),
      "ItemList positions are 1..n with no gaps",
    );
  }

  check(!JSON.stringify(nodes).includes("aggregateRating"), "no aggregateRating anywhere");

  const productNodes = nodes.filter((node) => isType(node, "Product"));
  const productIds = productNodes.map((node) => node["@id"]);
  check(
    new Set(productIds).size === productIds.length,
    "no duplicate Product @id",
    `${productIds.length} nodes, ${new Set(productIds).size} unique`,
  );
  if (productLists[0]) {
    check(
      productNodes.length === (productLists[0].itemListElement || []).length,
      "one Product node per ListItem",
      `${productNodes.length} Product vs ${(productLists[0].itemListElement || []).length} ListItem`,
    );
  }

  const store = nodes.find((node) => isType(node, "ElectronicsStore") || isType(node, "Store"));
  const addresslessLocalBusiness = nodes.find(
    (node) => isType(node, "LocalBusiness") && !node.address,
  );
  check(!addresslessLocalBusiness, "no address-less LocalBusiness node");

  if (store) {
    check(Boolean(store.address?.streetAddress), "store has a street address");
    check(Boolean(store.address?.postalCode), "store has a postal code");
    check(Boolean(store.telephone), "store has a telephone");
    check(Boolean(store.priceRange), "store has a priceRange");
    check(Boolean(store.openingHours || store.openingHoursSpecification), "store has opening hours");
    check(
      Number.isFinite(store.geo?.latitude) && Number.isFinite(store.geo?.longitude),
      "store has numeric geo coordinates",
    );
    if (RULES.store.geo) {
      // Guards against a silent regression to unverified coordinates — Gurgaon's
      // previous pair sat ~750 m off the real Sector 47 unit.
      const [lat, lon] = RULES.store.geo;
      check(
        Math.abs(store.geo?.latitude - lat) < 1e-6 && Math.abs(store.geo?.longitude - lon) < 1e-6,
        "store geo is the GBP-verified pair",
        `got ${store.geo?.latitude}, ${store.geo?.longitude}; expected ${lat}, ${lon}`,
      );
    }
    if (RULES.store.addressRegion) {
      check(
        store.address?.addressRegion === RULES.store.addressRegion,
        `addressRegion is "${RULES.store.addressRegion}", spelled in full`,
        `got "${store.address?.addressRegion}"`,
      );
    }
    if (RULES.store.openingHours) {
      check(
        store.openingHours === RULES.store.openingHours,
        `opening hours are ${RULES.store.openingHours}`,
        `got "${store.openingHours}"`,
      );
    }
  } else {
    fail("a store node is present", "no ElectronicsStore / Store node found");
  }

  /* --------------------------------- FAQ --------------------------------- */
  const faqPages = nodes.filter((node) => isType(node, "FAQPage"));
  check(faqPages.length === 1, "exactly one FAQPage node", `found ${faqPages.length}`);

  const faqEntities = faqPages[0]?.mainEntity || [];
  if (RULES.faqCount) {
    check(faqEntities.length === RULES.faqCount, `FAQPage has ${RULES.faqCount} questions`, `found ${faqEntities.length}`);
  }

  const w = RULES.faqWords;
  const shortAnswers = !w ? [] : faqEntities
    .map((item, index) => ({
      index: index + 1,
      words: wordCount(item?.acceptedAnswer?.text),
      question: item?.name,
    }))
    .filter((item) => item.words < w.min || item.words > w.max);
  if (w) check(
    shortAnswers.length === 0,
    `every FAQ answer is ${w.min}-${w.max} words`,
    shortAnswers.map((item) => `#${item.index}=${item.words}w`).join(", "),
  );

  // Every schema question must actually be on the page, word for word.
  const missingFromDom = faqEntities
    .map((item) => item?.name)
    .filter((question) => question && !text.includes(stripTags(question)));
  check(
    missingFromDom.length === 0,
    "every FAQPage question is rendered in the DOM",
    missingFromDom.slice(0, 3).join(" | "),
  );

  /* ---------------------------- internal links --------------------------- */
  // Body only — Part 6.6 requires these in body copy, "not only in the footer".
  // The header nav is excluded for the same reason.
  const missingLinks = RULES.requiredLinks.filter((href) => !bodyHtml.includes(`href="${href}"`));
  check(
    missingLinks.length === 0,
    `all ${RULES.requiredLinks.length} required internal links appear in body copy`,
    missingLinks.join(", "),
  );

  /* -------------------------------- report ------------------------------- */
  console.log("");
  for (const result of results) {
    console.log(`  ${result.ok ? "PASS" : "FAIL"}  ${result.label}${result.detail && !result.ok ? `\n         ${result.detail}` : ""}`);
  }
  const failures = results.filter((result) => !result.ok);
  console.log(`\n${"=".repeat(78)}`);
  console.log(`${results.length - failures.length} passed, ${failures.length} failed`);
  if (failures.length > 0) {
    console.log("\nFailures:");
    failures.forEach((result) => console.log(`  - ${result.label}${result.detail ? ` (${result.detail})` : ""}`));
  }
  console.log("");
  process.exit(failures.length === 0 ? 0 : 1);
}

main();
