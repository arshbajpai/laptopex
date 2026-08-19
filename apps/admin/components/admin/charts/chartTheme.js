/**
 * One palette for every CRM report surface.
 *
 * Hex rather than Tailwind classes because these values are handed to SVG fill
 * and stroke attributes, and a class name built at runtime would be purged from
 * the production bundle.
 *
 * Status colours run cold-to-won on purpose, so a stacked bar reads as progress
 * from left to right without needing the legend.
 */

export const STATUS_COLORS = {
  new: "#94a3b8",
  not_contacted: "#fbbf24",
  contacted: "#38bdf8",
  interested: "#818cf8",
  follow_up: "#a78bfa",
  negotiation: "#e879f9",
  sales_qualified: "#10b981",
  converted: "#0d9488",
  not_interested: "#fb923c",
  lost: "#f43f5e",
  unspecified: "#cbd5e1",
};

export const QUALITY_COLORS = {
  hot: "#f43f5e",
  warm: "#f59e0b",
  fresh: "#38bdf8",
  cold: "#94a3b8",
  spam: "#52525b",
  unspecified: "#cbd5e1",
};

export const SERIES_COLORS = {
  leads: "#6366f1",
  qualified: "#10b981",
  paid: "#8b5cf6",
  unpaid: "#38bdf8",
  revenue: "#0ea5e9",
  lost: "#f43f5e",
};

/** Used for keys nobody has assigned a colour to - campaigns, cities, reasons. */
const FALLBACK_PALETTE = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
  "#ec4899",
  "#84cc16",
];

/**
 * Same key, same colour, every render and every page - a campaign that is
 * indigo in the table has to be indigo in the chart beside it.
 */
export function colorForKey(key, index = 0) {
  const text = String(key || "");
  if (!text) {
    return FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
  }
  let hash = 0;
  for (let position = 0; position < text.length; position += 1) {
    hash = (hash * 31 + text.charCodeAt(position)) >>> 0;
  }
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

export function statusColor(key) {
  return STATUS_COLORS[String(key || "").toLowerCase()] || colorForKey(key);
}

export function qualityColor(key) {
  return QUALITY_COLORS[String(key || "").toLowerCase()] || colorForKey(key);
}

const NUMBER_FORMAT = new Intl.NumberFormat("en-IN");

export function formatNumber(value) {
  return NUMBER_FORMAT.format(Number(value) || 0);
}

/** Indian short form: 12.4L, 1.2Cr - a report reads better than ₹4,203,294. */
export function formatCurrencyShort(value) {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)}Cr`;
  }
  if (Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  if (Math.abs(amount) >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return `₹${NUMBER_FORMAT.format(Math.round(amount))}`;
}

export function formatCurrencyFull(value) {
  return `₹${NUMBER_FORMAT.format(Math.round(Number(value) || 0))}`;
}

export function formatPercent(value) {
  return `${(Number(value) || 0).toFixed(1)}%`;
}

export function formatShortDate(value) {
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return String(value || "");
  }
  return parsed.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
