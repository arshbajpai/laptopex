// Six READ-ONLY Google Ads tools. Each builds a GAQL string, runs it via
// searchStream, and maps rows into clean JSON. No mutate/write operations exist.
import { z } from "zod";
import { runGaql, micros, num, config } from "./googleAds.js";

// Dates are interpolated into GAQL, so validate strictly (YYYY-MM-DD) to keep
// the queries injection-safe. Non-matching input is rejected by Zod before use.
const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD");

function fmt(d) {
  return d.toISOString().slice(0, 10);
}

// Default window: last 30 days (inclusive of today), in server-local terms is
// fine here since Google Ads treats the date as the account's timezone day.
function defaultRange() {
  const end = new Date();
  const start = new Date(end.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { start_date: fmt(start), end_date: fmt(end) };
}

const dateRangeShape = {
  start_date: dateStr.optional().describe("Start date YYYY-MM-DD (default: 30 days ago)"),
  end_date: dateStr.optional().describe("End date YYYY-MM-DD (default: today)"),
};

function resolveRange(args) {
  const def = defaultRange();
  return {
    start: args.start_date || def.start_date,
    end: args.end_date || def.end_date,
  };
}

// Wrap a mapper into an MCP tool result, catching errors into isError responses.
function ok(payload) {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function fail(error) {
  return {
    isError: true,
    content: [{ type: "text", text: `Error: ${error.message || String(error)}` }],
  };
}

function textList(items) {
  // RSA headlines/descriptions are arrays of { text, pinnedField? }.
  if (!Array.isArray(items)) return [];
  return items.map((i) => i?.text).filter(Boolean);
}

export function registerTools(server) {
  server.registerTool(
    "query_campaigns",
    {
      description:
        "List all campaigns with status, channel type, budget (daily, in account currency) and bidding strategy. Read-only.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const rows = await runGaql(`
          SELECT campaign.id, campaign.name, campaign.status,
                 campaign.advertising_channel_type, campaign.bidding_strategy_type,
                 campaign_budget.amount_micros, campaign_budget.delivery_method
          FROM campaign
          ORDER BY campaign.id
        `);
        const campaigns = rows.map((r) => ({
          id: r.campaign?.id,
          name: r.campaign?.name,
          status: r.campaign?.status,
          channel_type: r.campaign?.advertisingChannelType,
          bidding_strategy_type: r.campaign?.biddingStrategyType,
          daily_budget: micros(r.campaignBudget?.amountMicros),
          budget_delivery: r.campaignBudget?.deliveryMethod,
        }));
        return ok({ customer_id: config.customerId, count: campaigns.length, campaigns });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "query_ad_performance",
    {
      description:
        "Campaign-level performance for a date range: impressions, clicks, CTR, cost, conversions and conversion value. Read-only.",
      inputSchema: dateRangeShape,
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const { start, end } = resolveRange(args || {});
        const rows = await runGaql(`
          SELECT campaign.id, campaign.name, campaign.status,
                 metrics.impressions, metrics.clicks, metrics.ctr,
                 metrics.cost_micros, metrics.average_cpc,
                 metrics.conversions, metrics.conversions_value
          FROM campaign
          WHERE segments.date BETWEEN '${start}' AND '${end}'
          ORDER BY metrics.cost_micros DESC
        `);
        const performance = rows.map((r) => ({
          campaign_id: r.campaign?.id,
          campaign_name: r.campaign?.name,
          status: r.campaign?.status,
          impressions: num(r.metrics?.impressions),
          clicks: num(r.metrics?.clicks),
          ctr: num(r.metrics?.ctr),
          cost: micros(r.metrics?.costMicros),
          avg_cpc: micros(r.metrics?.averageCpc),
          conversions: num(r.metrics?.conversions),
          conversions_value: num(r.metrics?.conversionsValue),
        }));
        return ok({ date_range: { start, end }, count: performance.length, performance });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "query_conversion_actions",
    {
      description:
        "List all conversion actions with status, type and category (e.g. the SalesQualified offline action). Read-only.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const rows = await runGaql(`
          SELECT conversion_action.id, conversion_action.name, conversion_action.status,
                 conversion_action.type, conversion_action.category,
                 conversion_action.primary_for_goal
          FROM conversion_action
          ORDER BY conversion_action.id
        `);
        const conversion_actions = rows.map((r) => ({
          id: r.conversionAction?.id,
          name: r.conversionAction?.name,
          status: r.conversionAction?.status,
          type: r.conversionAction?.type,
          category: r.conversionAction?.category,
          primary_for_goal: r.conversionAction?.primaryForGoal,
        }));
        return ok({ count: conversion_actions.length, conversion_actions });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "query_conversions_by_action",
    {
      description:
        "Actual recorded conversions segmented by conversion action for a date range. Optionally filter to one conversion_action_id. Read-only.",
      inputSchema: {
        ...dateRangeShape,
        conversion_action_id: z
          .string()
          .regex(/^\d+$/, "conversion_action_id must be numeric")
          .optional()
          .describe("Optional: restrict to a single conversion action id"),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const a = args || {};
        const { start, end } = resolveRange(a);
        let where = `segments.date BETWEEN '${start}' AND '${end}'`;
        if (a.conversion_action_id) {
          where += ` AND segments.conversion_action = 'customers/${config.customerId}/conversionActions/${a.conversion_action_id}'`;
        }
        const rows = await runGaql(`
          SELECT campaign.name, segments.conversion_action, segments.conversion_action_name,
                 metrics.conversions, metrics.all_conversions, metrics.conversions_value
          FROM campaign
          WHERE ${where}
          ORDER BY metrics.conversions DESC
        `);
        // Aggregate across campaigns per conversion action for a clean summary.
        const byAction = new Map();
        for (const r of rows) {
          const key = r.segments?.conversionAction || "unknown";
          const cur =
            byAction.get(key) || {
              conversion_action: key,
              conversion_action_name: r.segments?.conversionActionName,
              conversions: 0,
              all_conversions: 0,
              conversions_value: 0,
            };
          cur.conversions += num(r.metrics?.conversions) || 0;
          cur.all_conversions += num(r.metrics?.allConversions) || 0;
          cur.conversions_value += num(r.metrics?.conversionsValue) || 0;
          byAction.set(key, cur);
        }
        const results = [...byAction.values()].sort((x, y) => y.conversions - x.conversions);
        return ok({ date_range: { start, end }, count: results.length, conversions: results });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "query_keywords",
    {
      description:
        "Keyword-level performance for a date range: keyword text, match type, status, impressions, clicks, CTR, cost, conversions. Paginated via offset/limit. Read-only.",
      inputSchema: {
        ...dateRangeShape,
        limit: z.number().int().min(1).max(500).optional().describe("Page size (default 100)"),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Rows to skip (default 0). Use next_offset from a prior call for the next page."),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const a = args || {};
        const { start, end } = resolveRange(a);
        const limit = a.limit || 100;
        const offset = a.offset || 0;
        // GAQL has no OFFSET keyword, so fetch the full ordered set and slice in
        // memory — this also yields an exact total. criterion_id is a stable
        // secondary sort so page boundaries don't shift between calls on ties.
        const rows = await runGaql(`
          SELECT campaign.name, ad_group.name,
                 ad_group_criterion.criterion_id,
                 ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type,
                 ad_group_criterion.status,
                 metrics.impressions, metrics.clicks, metrics.ctr,
                 metrics.cost_micros, metrics.conversions
          FROM keyword_view
          WHERE segments.date BETWEEN '${start}' AND '${end}'
          ORDER BY metrics.impressions DESC, ad_group_criterion.criterion_id ASC
        `);
        const total = rows.length;
        const keywords = rows.slice(offset, offset + limit).map((r) => ({
          campaign: r.campaign?.name,
          ad_group: r.adGroup?.name,
          keyword: r.adGroupCriterion?.keyword?.text,
          match_type: r.adGroupCriterion?.keyword?.matchType,
          status: r.adGroupCriterion?.status,
          impressions: num(r.metrics?.impressions),
          clicks: num(r.metrics?.clicks),
          ctr: num(r.metrics?.ctr),
          cost: micros(r.metrics?.costMicros),
          conversions: num(r.metrics?.conversions),
        }));
        const next_offset = offset + limit < total ? offset + limit : null;
        return ok({
          date_range: { start, end },
          total,
          offset,
          limit,
          count: keywords.length,
          next_offset,
          keywords,
        });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "query_ads",
    {
      description:
        "Ad-level data for a date range: ad copy (RSA headlines/descriptions), ad type, status, plus impressions, clicks and CTR per ad. Paginated via offset/limit. Read-only.",
      inputSchema: {
        ...dateRangeShape,
        limit: z.number().int().min(1).max(500).optional().describe("Page size (default 100)"),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Rows to skip (default 0). Use next_offset from a prior call for the next page."),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const a = args || {};
        const { start, end } = resolveRange(a);
        const limit = a.limit || 100;
        const offset = a.offset || 0;
        // GAQL has no OFFSET keyword, so fetch the full ordered set and slice in
        // memory — this also yields an exact total. ad.id is a stable secondary
        // sort so page boundaries don't shift between calls on ties.
        const rows = await runGaql(`
          SELECT campaign.name, ad_group.name,
                 ad_group_ad.ad.id, ad_group_ad.ad.type, ad_group_ad.status,
                 ad_group_ad.ad.responsive_search_ad.headlines,
                 ad_group_ad.ad.responsive_search_ad.descriptions,
                 ad_group_ad.ad.final_urls,
                 metrics.impressions, metrics.clicks, metrics.ctr
          FROM ad_group_ad
          WHERE segments.date BETWEEN '${start}' AND '${end}'
          ORDER BY metrics.impressions DESC, ad_group_ad.ad.id ASC
        `);
        const total = rows.length;
        const ads = rows.slice(offset, offset + limit).map((r) => ({
          campaign: r.campaign?.name,
          ad_group: r.adGroup?.name,
          ad_id: r.adGroupAd?.ad?.id,
          ad_type: r.adGroupAd?.ad?.type,
          status: r.adGroupAd?.status,
          headlines: textList(r.adGroupAd?.ad?.responsiveSearchAd?.headlines),
          descriptions: textList(r.adGroupAd?.ad?.responsiveSearchAd?.descriptions),
          final_urls: r.adGroupAd?.ad?.finalUrls || [],
          impressions: num(r.metrics?.impressions),
          clicks: num(r.metrics?.clicks),
          ctr: num(r.metrics?.ctr),
        }));
        const next_offset = offset + limit < total ? offset + limit : null;
        return ok({
          date_range: { start, end },
          total,
          offset,
          limit,
          count: ads.length,
          next_offset,
          ads,
        });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
