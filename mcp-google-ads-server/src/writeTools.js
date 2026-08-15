// Google Ads WRITE tools. These spend real money, so four rules hold for all
// of them and are enforced here rather than left to the caller's good manners:
//
//   1. validate_only defaults to TRUE. Every tool is a dry run unless the
//      caller explicitly passes validate_only: false. Google runs its full
//      server-side validation either way, so a dry run surfaces the same
//      errors a live call would, without creating anything.
//   2. Campaigns are created PAUSED. There is no tool here that enables a
//      campaign — starting spend is a human decision, made in the Google Ads
//      interface. pause_campaign exists; resume_campaign deliberately does not.
//   3. Money inputs are checked against config.maxDailyBudget / maxCpcBid
//      BEFORE the request is built, so an over-cap value never leaves this box.
//   4. Every mutate is audited (see audit.js) with the intent record written
//      first; if it cannot be written, the mutate does not happen.
//
// Registration is gated on config.writesEnabled in server.js.
import { z } from "zod";
import { runGaql, runMutate, config, toMicros, resourceName } from "./googleAds.js";
import { auditIntent, auditOutcome } from "./audit.js";

function ok(payload) {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function fail(error) {
  return {
    isError: true,
    content: [{ type: "text", text: `Error: ${error.message || String(error)}` }],
  };
}

const validateOnlyShape = {
  validate_only: z
    .boolean()
    .optional()
    .describe(
      "Default true. True = dry run, Google validates and discards, nothing is created or changed. " +
        "Pass false ONLY after a dry run has come back clean and the user has approved the live change.",
    ),
};

// Default-true has to be explicit: `args.validate_only || true` would swallow a
// deliberate false.
const isDryRun = (args) => args?.validate_only !== false;

const idStr = (label) => z.string().regex(/^\d+$/, `${label} must be numeric`);

function assertWithinCap(amount, cap, label) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }
  if (amount > cap) {
    throw new Error(
      `${label} of ${amount} exceeds the configured ceiling of ${cap} (account currency). ` +
        `This request was rejected locally and never sent to Google. ` +
        `Raise GOOGLE_ADS_MAX_DAILY_BUDGET / GOOGLE_ADS_MAX_CPC_BID if this is intentional.`,
    );
  }
}

// Single funnel for every mutate: audit intent, call, audit outcome.
async function guardedMutate({ tool, service, operations, validateOnly }) {
  const auditId = auditIntent({ tool, service, operations, validateOnly });
  try {
    const res = await runMutate(service, operations, { validateOnly });
    auditOutcome(auditId, { ok: true, result: res.results });
    return { ...res, audit_id: auditId };
  } catch (e) {
    auditOutcome(auditId, { ok: false, error: e.message });
    throw e;
  }
}

// A dry run returns no resource names — Google made nothing to name.
function summarise(res, appliedMessage) {
  return {
    dry_run: res.validate_only,
    status: res.validate_only
      ? "VALIDATED — nothing was created or changed. Re-run with validate_only: false to apply."
      : appliedMessage,
    resource_names: res.results,
    audit_id: res.audit_id,
  };
}

const lastId = (name) => (name || "").split("/").pop() || null;

export function registerWriteTools(server) {
  // ---- budgets ----------------------------------------------------------
  server.registerTool(
    "create_campaign_budget",
    {
      description:
        "Create a campaign budget (daily, account currency). A campaign needs a budget to exist first. " +
        "Dry run by default. Note: a dry run cannot return a budget id, so to build a campaign you must " +
        "create the budget for real first — an unattached budget spends nothing.",
      inputSchema: {
        name: z.string().min(1).max(255).describe("Budget name, must be unique in the account"),
        daily_budget: z.number().positive().describe("Daily amount in account currency (INR)"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        assertWithinCap(args.daily_budget, config.maxDailyBudget, "Daily budget");
        const res = await guardedMutate({
          tool: "create_campaign_budget",
          service: "campaignBudgets",
          validateOnly,
          operations: [
            {
              create: {
                name: args.name,
                amountMicros: toMicros(args.daily_budget),
                deliveryMethod: "STANDARD",
                explicitlyShared: false,
              },
            },
          ],
        });
        return ok({
          ...summarise(res, `Budget created at ${args.daily_budget}/day.`),
          budget_id: lastId(res.results[0]),
        });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "update_campaign_budget",
    {
      description:
        "Change the daily budget of an existing campaign. Takes the campaign id and looks up its budget. " +
        "Dry run by default.",
      inputSchema: {
        campaign_id: idStr("campaign_id"),
        daily_budget: z.number().positive().describe("New daily amount in account currency (INR)"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        assertWithinCap(args.daily_budget, config.maxDailyBudget, "Daily budget");
        const rows = await runGaql(`
          SELECT campaign.id, campaign.name, campaign_budget.resource_name,
                 campaign_budget.amount_micros
          FROM campaign
          WHERE campaign.id = ${args.campaign_id}
        `);
        const budgetResource = rows[0]?.campaignBudget?.resourceName;
        if (!budgetResource) {
          throw new Error(`No campaign found with id ${args.campaign_id}, or it has no budget attached.`);
        }
        const res = await guardedMutate({
          tool: "update_campaign_budget",
          service: "campaignBudgets",
          validateOnly,
          operations: [
            {
              update: { resourceName: budgetResource, amountMicros: toMicros(args.daily_budget) },
              updateMask: "amount_micros",
            },
          ],
        });
        return ok({
          ...summarise(res, `Budget updated to ${args.daily_budget}/day.`),
          campaign_name: rows[0]?.campaign?.name,
          previous_daily_budget: Number(rows[0]?.campaignBudget?.amountMicros || 0) / 1_000_000,
        });
      } catch (e) {
        return fail(e);
      }
    },
  );

  // ---- campaigns --------------------------------------------------------
  server.registerTool(
    "create_search_campaign",
    {
      description:
        "Create a Search campaign. ALWAYS created PAUSED — nothing spends until a human enables it in the " +
        "Google Ads interface. Requires an existing budget id (see create_campaign_budget). Search network " +
        "and display expansion are off; only Google Search is targeted. Dry run by default.",
      inputSchema: {
        name: z.string().min(1).max(255),
        budget_id: idStr("budget_id").describe("From create_campaign_budget"),
        bidding_strategy: z
          .enum(["manual_cpc", "maximize_clicks", "maximize_conversions"])
          .describe("manual_cpc gives the tightest control on a new campaign"),
        start_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("YYYY-MM-DD, defaults to Google's own default (today)"),
        end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        const bidding =
          args.bidding_strategy === "manual_cpc"
            ? { manualCpc: { enhancedCpcEnabled: false } }
            : args.bidding_strategy === "maximize_clicks"
              ? { targetSpend: {} }
              : { maximizeConversions: {} };

        const res = await guardedMutate({
          tool: "create_search_campaign",
          service: "campaigns",
          validateOnly,
          operations: [
            {
              create: {
                name: args.name,
                status: "PAUSED", // never configurable — see rule 2 at the top
                advertisingChannelType: "SEARCH",
                campaignBudget: resourceName("campaignBudgets", args.budget_id),
                networkSettings: {
                  targetGoogleSearch: true,
                  targetSearchNetwork: false,
                  targetContentNetwork: false,
                  targetPartnerSearchNetwork: false,
                },
                ...bidding,
                ...(args.start_date ? { startDate: args.start_date } : {}),
                ...(args.end_date ? { endDate: args.end_date } : {}),
              },
            },
          ],
        });
        return ok({
          ...summarise(res, "Campaign created in PAUSED status. Enable it in the Google Ads UI when ready."),
          campaign_id: lastId(res.results[0]),
        });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "pause_campaign",
    {
      description:
        "Pause a campaign. There is no matching resume tool by design — turning spend back on is a human " +
        "decision made in the Google Ads interface. Dry run by default.",
      inputSchema: { campaign_id: idStr("campaign_id"), ...validateOnlyShape },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        const res = await guardedMutate({
          tool: "pause_campaign",
          service: "campaigns",
          validateOnly,
          operations: [
            {
              update: { resourceName: resourceName("campaigns", args.campaign_id), status: "PAUSED" },
              updateMask: "status",
            },
          ],
        });
        return ok(summarise(res, "Campaign paused."));
      } catch (e) {
        return fail(e);
      }
    },
  );

  // ---- location targeting ----------------------------------------------
  server.registerTool(
    "find_geo_targets",
    {
      description:
        "Look up Google geo target constant ids by name, e.g. 'Noida' or 'Bangalore'. Read-only. " +
        "Use the returned ids with add_campaign_locations.",
      inputSchema: {
        name: z.string().min(2).describe("Place name to search for"),
        country_code: z.string().length(2).optional().describe("Two-letter code, defaults to IN"),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        // Single-quoted literal in GAQL — strip quotes/backslashes from input.
        const safeName = args.name.replace(/['"\\]/g, "");
        const country = (args.country_code || "IN").replace(/[^A-Za-z]/g, "").toUpperCase();
        const rows = await runGaql(`
          SELECT geo_target_constant.id, geo_target_constant.name,
                 geo_target_constant.canonical_name, geo_target_constant.target_type,
                 geo_target_constant.country_code
          FROM geo_target_constant
          WHERE geo_target_constant.name LIKE '%${safeName}%'
            AND geo_target_constant.country_code = '${country}'
            AND geo_target_constant.status = 'ENABLED'
          LIMIT 25
        `);
        return ok({
          count: rows.length,
          geo_targets: rows.map((r) => ({
            id: r.geoTargetConstant?.id,
            name: r.geoTargetConstant?.name,
            canonical_name: r.geoTargetConstant?.canonicalName,
            target_type: r.geoTargetConstant?.targetType,
          })),
        });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "add_campaign_locations",
    {
      description:
        "Add location targeting to a campaign, using geo target constant ids from find_geo_targets. " +
        "A campaign with no location criteria targets everywhere — always set this before enabling. " +
        "Dry run by default.",
      inputSchema: {
        campaign_id: idStr("campaign_id"),
        geo_target_ids: z
          .array(idStr("geo_target_id"))
          .min(1)
          .max(50)
          .describe("From find_geo_targets"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        const res = await guardedMutate({
          tool: "add_campaign_locations",
          service: "campaignCriteria",
          validateOnly,
          operations: args.geo_target_ids.map((gid) => ({
            create: {
              campaign: resourceName("campaigns", args.campaign_id),
              // geo target constants are global, not customer-scoped.
              location: { geoTargetConstant: `geoTargetConstants/${gid}` },
            },
          })),
        });
        return ok(summarise(res, `${args.geo_target_ids.length} location(s) added.`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  // ---- ad groups --------------------------------------------------------
  server.registerTool(
    "create_ad_group",
    {
      description:
        "Create a standard Search ad group inside a campaign. Created ENABLED, which is safe because the " +
        "parent campaign is PAUSED and gates all spend. Dry run by default.",
      inputSchema: {
        name: z.string().min(1).max(255),
        campaign_id: idStr("campaign_id"),
        cpc_bid: z.number().positive().describe("Default max CPC in account currency (INR)"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        assertWithinCap(args.cpc_bid, config.maxCpcBid, "CPC bid");
        const res = await guardedMutate({
          tool: "create_ad_group",
          service: "adGroups",
          validateOnly,
          operations: [
            {
              create: {
                name: args.name,
                campaign: resourceName("campaigns", args.campaign_id),
                status: "ENABLED",
                type: "SEARCH_STANDARD",
                cpcBidMicros: toMicros(args.cpc_bid),
              },
            },
          ],
        });
        return ok({
          ...summarise(res, "Ad group created."),
          ad_group_id: lastId(res.results[0]),
        });
      } catch (e) {
        return fail(e);
      }
    },
  );

  // ---- keywords ---------------------------------------------------------
  server.registerTool(
    "add_keywords",
    {
      description:
        "Add keywords to an ad group. Each keyword counts as one API operation against the daily quota. " +
        "Dry run by default.",
      inputSchema: {
        ad_group_id: idStr("ad_group_id"),
        keywords: z
          .array(
            z.object({
              text: z.string().min(1).max(80),
              match_type: z.enum(["EXACT", "PHRASE", "BROAD"]),
            }),
          )
          .min(1)
          .max(100),
        negative: z
          .boolean()
          .optional()
          .describe("True adds them as negative keywords instead"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        const res = await guardedMutate({
          tool: "add_keywords",
          service: "adGroupCriteria",
          validateOnly,
          operations: args.keywords.map((k) => ({
            create: {
              adGroup: resourceName("adGroups", args.ad_group_id),
              status: "ENABLED",
              ...(args.negative ? { negative: true } : {}),
              keyword: { text: k.text, matchType: k.match_type },
            },
          })),
        });
        return ok(
          summarise(res, `${args.keywords.length} ${args.negative ? "negative " : ""}keyword(s) added.`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "pause_keyword",
    {
      description:
        "Pause one keyword. criterion_id comes from query_keywords. Dry run by default.",
      inputSchema: {
        ad_group_id: idStr("ad_group_id"),
        criterion_id: idStr("criterion_id"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        const res = await guardedMutate({
          tool: "pause_keyword",
          service: "adGroupCriteria",
          validateOnly,
          operations: [
            {
              update: {
                resourceName: resourceName("adGroupCriteria", args.ad_group_id, args.criterion_id),
                status: "PAUSED",
              },
              updateMask: "status",
            },
          ],
        });
        return ok(summarise(res, "Keyword paused."));
      } catch (e) {
        return fail(e);
      }
    },
  );

  // ---- ads --------------------------------------------------------------
  server.registerTool(
    "create_responsive_search_ad",
    {
      description:
        "Create a responsive search ad in an ad group. Google requires 3-15 headlines (30 chars each) and " +
        "2-4 descriptions (90 chars each); those limits are enforced here so you get a clear error rather " +
        "than a Google policy rejection. Dry run by default.",
      inputSchema: {
        ad_group_id: idStr("ad_group_id"),
        final_url: z.string().url().describe("Landing page URL"),
        headlines: z.array(z.string().min(1).max(30)).min(3).max(15),
        descriptions: z.array(z.string().min(1).max(90)).min(2).max(4),
        path1: z.string().max(15).optional().describe("First display-URL path segment"),
        path2: z.string().max(15).optional().describe("Second display-URL path segment"),
        ...validateOnlyShape,
      },
    },
    async (args) => {
      try {
        const validateOnly = isDryRun(args);
        const res = await guardedMutate({
          tool: "create_responsive_search_ad",
          service: "adGroupAds",
          validateOnly,
          operations: [
            {
              create: {
                adGroup: resourceName("adGroups", args.ad_group_id),
                status: "ENABLED", // parent campaign is PAUSED; this spends nothing
                ad: {
                  finalUrls: [args.final_url],
                  responsiveSearchAd: {
                    headlines: args.headlines.map((text) => ({ text })),
                    descriptions: args.descriptions.map((text) => ({ text })),
                    ...(args.path1 ? { path1: args.path1 } : {}),
                    ...(args.path2 ? { path2: args.path2 } : {}),
                  },
                },
              },
            },
          ],
        });
        return ok(summarise(res, "Responsive search ad created."));
      } catch (e) {
        return fail(e);
      }
    },
  );
}
