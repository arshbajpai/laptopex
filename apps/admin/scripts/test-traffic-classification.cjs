#!/usr/bin/env node

const { classifyTrafficContext, isUnpaidTrafficType } = require("./workers/traffic-classification.cjs");

const TEST_CASES = [
  {
    name: "Paid - Google Ads with full UTM",
    input: {
      utm: {
        source: "google",
        medium: "cpc",
        campaign: "summer_sale",
        term: "refurbished laptop",
        content: "ad_a",
      },
      referrerUrl: "https://www.google.com/search?q=refurbished+laptop",
      pagePath: "/?utm_source=google&utm_medium=cpc&utm_campaign=summer_sale",
    },
    expected: { trafficType: "paid", source: "google", campaign: "summer_sale", isPaid: true },
  },
  {
    name: "Paid - Facebook Ads with UTM",
    input: {
      utm: {
        source: "facebook",
        medium: "ads",
        campaign: "festive_offer",
      },
      referrerUrl: "https://www.facebook.com/",
      pagePath: "/?utm_source=facebook&utm_medium=ads&utm_campaign=festive_offer",
    },
    expected: { trafficType: "paid", source: "facebook", campaign: "festive_offer", isPaid: true },
  },
  {
    name: "Paid - Facebook fbclid without UTM",
    input: {
      utm: {},
      referrerUrl: "https://www.facebook.com/",
      pagePath: "/landing?fbclid=IwAR1abc",
    },
    expected: { trafficType: "paid", source: "facebook", campaign: "fb_paid_unknown", isPaid: true },
  },
  {
    name: "Organic - Google search referrer",
    input: {
      utm: {},
      referrerUrl: "https://www.google.com/search?q=used+laptop",
      pagePath: "/store",
    },
    expected: {
      trafficType: "organic",
      source: "search_engine",
      campaign: "organic_default",
      isPaid: false,
    },
  },
  {
    name: "Organic - srsltid without referrer",
    input: {
      utm: {},
      referrerUrl: "",
      pagePath: "/product/dell-latitude?srsltid=AfmBOop123",
    },
    expected: {
      trafficType: "organic",
      source: "search_engine",
      campaign: "organic_default",
      isPaid: false,
    },
  },
  {
    name: "Referral - Facebook non-ad",
    input: {
      utm: {},
      referrerUrl: "https://www.facebook.com/somepage/posts/123",
      pagePath: "/blogs",
    },
    expected: {
      trafficType: "referral",
      source: "facebook.com",
      campaign: "referral_default",
      isPaid: false,
    },
  },
  {
    name: "Referral - Random website",
    input: {
      utm: {},
      referrerUrl: "https://techblog.example.com/recommendations",
      pagePath: "/product/hp-840",
    },
    expected: {
      trafficType: "referral",
      source: "techblog.example.com",
      campaign: "referral_default",
      isPaid: false,
    },
  },
  {
    name: "AI - ChatGPT",
    input: {
      utm: {},
      referrerUrl: "https://chatgpt.com/c/abc",
      pagePath: "/",
    },
    expected: { trafficType: "ai", source: "chatgpt", campaign: "ai_default", isPaid: false },
  },
  {
    name: "AI - Perplexity",
    input: {
      utm: {},
      referrerUrl: "https://www.perplexity.ai/search/xyz",
      pagePath: "/",
    },
    expected: { trafficType: "ai", source: "perplexity", campaign: "ai_default", isPaid: false },
  },
  {
    name: "Direct - no referrer no UTM",
    input: {
      utm: {},
      referrerUrl: "",
      pagePath: "/",
    },
    expected: { trafficType: "direct", source: "direct", campaign: "direct_default", isPaid: false },
  },
];

function assertCase(caseName, actual, expected) {
  const failures = [];
  if (actual.trafficType !== expected.trafficType) {
    failures.push(`traffic_type expected "${expected.trafficType}" got "${actual.trafficType}"`);
  }
  if (actual.source !== expected.source) {
    failures.push(`source expected "${expected.source}" got "${actual.source}"`);
  }
  if (actual.campaign !== expected.campaign) {
    failures.push(`campaign expected "${expected.campaign}" got "${actual.campaign}"`);
  }
  if (actual.isPaid !== expected.isPaid) {
    failures.push(`is_paid expected "${expected.isPaid}" got "${actual.isPaid}"`);
  }

  if (failures.length > 0) {
    throw new Error(`[${caseName}] ${failures.join("; ")}`);
  }
}

function run() {
  const allowed = new Set(["paid", "organic", "referral", "direct", "ai"]);
  const results = TEST_CASES.map((testCase) => {
    const classification = classifyTrafficContext(testCase.input);
    const result = {
      name: testCase.name,
      traffic_type: classification.trafficType,
      source: classification.source,
      campaign: classification.campaign,
      is_paid: Boolean(classification.isPaid),
      paid_unpaid_group: classification.isPaid
        ? "PAID"
        : isUnpaidTrafficType(classification.trafficType)
          ? "UNPAID"
          : "UNKNOWN",
      rule: classification.ruleMatched,
    };
    assertCase(testCase.name, classification, testCase.expected);
    if (!allowed.has(result.traffic_type)) {
      throw new Error(`[${testCase.name}] invalid traffic_type "${result.traffic_type}"`);
    }
    return result;
  });

  const invalidPaidSplit = results.filter((item) => {
    if (item.traffic_type === "paid") {
      return item.paid_unpaid_group !== "PAID" || item.is_paid !== true;
    }
    return item.paid_unpaid_group !== "UNPAID" || item.is_paid !== false;
  });

  if (invalidPaidSplit.length > 0) {
    throw new Error(`Paid vs unpaid split mismatch in ${invalidPaidSplit.length} case(s).`);
  }

  console.log("Traffic classification validation results:");
  results.forEach((row, index) => {
    console.log(
      `${index + 1}. ${row.name}: traffic_type=${row.traffic_type}, source=${row.source}, campaign=${row.campaign}, is_paid=${row.is_paid}, group=${row.paid_unpaid_group}, rule=${row.rule}`,
    );
  });

  console.log("\nAll classification tests passed.");
}

try {
  run();
} catch (error) {
  console.error("[test-traffic-classification] failed:", error.message || error);
  process.exit(1);
}
