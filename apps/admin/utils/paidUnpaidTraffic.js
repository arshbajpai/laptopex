function normalizeText(value) {
  return String(value || "").trim();
}

function toLower(value) {
  return normalizeText(value).toLowerCase();
}

const VALID_TRAFFIC_TYPES = new Set(["paid", "organic", "referral", "direct", "ai"]);

function toPercentage(part, total) {
  const safeTotal = Number(total) || 0;
  if (safeTotal <= 0) {
    return 0;
  }
  return Number(((Number(part) / safeTotal) * 100).toFixed(1));
}

export function normalizeTrafficTypeForAnalytics(rawTrafficType, fallback = "direct") {
  const normalized = toLower(rawTrafficType);
  if (VALID_TRAFFIC_TYPES.has(normalized)) {
    return normalized;
  }
  const fallbackNormalized = toLower(fallback);
  if (VALID_TRAFFIC_TYPES.has(fallbackNormalized)) {
    return fallbackNormalized;
  }
  return "direct";
}

function buildTrafficInsight({
  totalVisitors = 0,
  paidVisitors = 0,
  unpaidVisitors = 0,
  paidLeads = 0,
  unpaidLeads = 0,
}) {
  const total = Number(totalVisitors) || 0;
  if (total <= 0) {
    return "No traffic data available for selected range.";
  }

  const paidShare = toPercentage(paidVisitors, total);
  const unpaidShare = toPercentage(unpaidVisitors, total);

  if (Number(paidVisitors) <= 0) {
    return `Unpaid traffic is driving ${unpaidShare.toFixed(1)}% of total visitors.`;
  }

  const totalLeads = (Number(paidLeads) || 0) + (Number(unpaidLeads) || 0);
  if (totalLeads > 0) {
    const paidLeadShare = toPercentage(paidLeads, totalLeads);
    if (paidLeadShare > paidShare) {
      return `Paid campaigns contribute ${paidShare.toFixed(1)}% of traffic but ${paidLeadShare.toFixed(1)}% of leads.`;
    }
  }

  return `Unpaid traffic is driving ${unpaidShare.toFixed(1)}% of total visitors.`;
}

export function aggregatePaidUnpaidTraffic(visitors = []) {
  const safeVisitors = Array.isArray(visitors) ? visitors : [];
  const totals = {
    paidVisitors: 0,
    unpaidVisitors: 0,
    paidLeads: 0,
    unpaidLeads: 0,
    organic: 0,
    referral: 0,
    direct: 0,
    ai: 0,
  };

  for (const visitor of safeVisitors) {
    const trafficType = normalizeTrafficTypeForAnalytics(visitor?.trafficType);
    const leads = Math.max(0, Number(visitor?.leadCount) || 0);

    if (trafficType === "paid") {
      totals.paidVisitors += 1;
      totals.paidLeads += leads;
      continue;
    }

    totals.unpaidVisitors += 1;
    totals.unpaidLeads += leads;
    if (trafficType === "organic") {
      totals.organic += 1;
    } else if (trafficType === "referral") {
      totals.referral += 1;
    } else if (trafficType === "ai") {
      totals.ai += 1;
    } else {
      totals.direct += 1;
    }
  }

  const totalVisitors = safeVisitors.length;
  const totalLeads = totals.paidLeads + totals.unpaidLeads;

  return {
    totalVisitors,
    paid: {
      count: totals.paidVisitors,
      percentage: toPercentage(totals.paidVisitors, totalVisitors),
    },
    unpaid: {
      count: totals.unpaidVisitors,
      percentage: toPercentage(totals.unpaidVisitors, totalVisitors),
    },
    breakdown: {
      organic: {
        count: totals.organic,
        percentageOfUnpaid: toPercentage(totals.organic, totals.unpaidVisitors),
      },
      referral: {
        count: totals.referral,
        percentageOfUnpaid: toPercentage(totals.referral, totals.unpaidVisitors),
      },
      direct: {
        count: totals.direct,
        percentageOfUnpaid: toPercentage(totals.direct, totals.unpaidVisitors),
      },
      ai: {
        count: totals.ai,
        percentageOfUnpaid: toPercentage(totals.ai, totals.unpaidVisitors),
      },
    },
    leads: {
      total: totalLeads,
      paid: totals.paidLeads,
      unpaid: totals.unpaidLeads,
      paidPercentage: toPercentage(totals.paidLeads, totalLeads),
      unpaidPercentage: toPercentage(totals.unpaidLeads, totalLeads),
    },
    insight: buildTrafficInsight({
      totalVisitors,
      paidVisitors: totals.paidVisitors,
      unpaidVisitors: totals.unpaidVisitors,
      paidLeads: totals.paidLeads,
      unpaidLeads: totals.unpaidLeads,
    }),
  };
}
