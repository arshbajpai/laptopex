import { Pool } from "pg";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import TrackingIpExclusion from "@/models/TrackingIpExclusion";
import VisitorSession from "@/models/VisitorSession";
import VisitorEvent from "@/models/VisitorEvent";

const CACHE_TTL_MS = 60_000;

let cachedExcludedIps = new Set();
let cacheExpiresAt = 0;
let refreshPromise = null;
let trackingPool = null;

function normalizeText(value) {
  return String(value || "").trim();
}

export function normalizeIpAddress(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text || text === "unknown") {
    return "";
  }
  if (text.startsWith("::ffff:")) {
    return text.slice(7);
  }
  return text;
}

function getIpCandidates(ipAddress) {
  const normalized = normalizeIpAddress(ipAddress);
  if (!normalized) {
    return [];
  }
  const candidates = new Set([normalized]);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(normalized)) {
    candidates.add(`::ffff:${normalized}`);
  }
  return [...candidates];
}

function getTrackingPool() {
  if (trackingPool) {
    return trackingPool;
  }
  const connectionString = normalizeText(process.env.TRACKING_DATABASE_URL);
  if (!connectionString) {
    return null;
  }
  trackingPool = new Pool({
    connectionString,
    max: 2,
  });
  return trackingPool;
}

async function refreshExcludedIpCache({ force = false } = {}) {
  const now = Date.now();
  if (!force && now < cacheExpiresAt && cachedExcludedIps.size >= 0) {
    return cachedExcludedIps;
  }
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    await connectToDatabase();
    const rows = await TrackingIpExclusion.find({})
      .sort({ createdAt: -1 })
      .select({ ipAddress: 1 })
      .lean();
    cachedExcludedIps = new Set(
      rows
        .map((row) => normalizeIpAddress(row?.ipAddress))
        .filter(Boolean),
    );
    cacheExpiresAt = Date.now() + CACHE_TTL_MS;
    return cachedExcludedIps;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function listExcludedTrackingIps() {
  await connectToDatabase();
  const rows = await TrackingIpExclusion.find({})
    .sort({ createdAt: -1 })
    .lean();
  cachedExcludedIps = new Set(
    rows
      .map((row) => normalizeIpAddress(row?.ipAddress))
      .filter(Boolean),
  );
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;
  return rows.map((row) => ({
    id: row?._id?.toString?.() || "",
    ipAddress: normalizeIpAddress(row?.ipAddress),
    note: normalizeText(row?.note),
    addedBy: {
      id: normalizeText(row?.addedBy?.id),
      name: normalizeText(row?.addedBy?.name),
      email: normalizeText(row?.addedBy?.email),
      role: normalizeText(row?.addedBy?.role),
    },
    cleanupStats: {
      sessionDeleted: Number(row?.cleanupStats?.sessionDeleted) || 0,
      eventDeleted: Number(row?.cleanupStats?.eventDeleted) || 0,
      trackingEventDeleted: Number(row?.cleanupStats?.trackingEventDeleted) || 0,
    },
    lastCleanupAt: row?.lastCleanupAt ? new Date(row.lastCleanupAt).toISOString() : "",
    createdAt: row?.createdAt ? new Date(row.createdAt).toISOString() : "",
    updatedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : "",
  }));
}

export async function isTrackingIpExcluded(ipAddress) {
  const normalized = normalizeIpAddress(ipAddress);
  if (!normalized) {
    return false;
  }

  const ipSet = await refreshExcludedIpCache();
  if (ipSet.has(normalized)) {
    return true;
  }

  if (Date.now() >= cacheExpiresAt && !refreshPromise) {
    refreshExcludedIpCache({ force: true }).catch(() => {});
  }
  return false;
}

export async function removeExcludedTrackingIpById(id) {
  const normalizedId = normalizeText(id);
  if (!normalizedId || !mongoose.Types.ObjectId.isValid(normalizedId)) {
    return { deleted: false };
  }
  await connectToDatabase();
  const result = await TrackingIpExclusion.deleteOne({ _id: normalizedId });
  await refreshExcludedIpCache({ force: true });
  return {
    deleted: Number(result?.deletedCount) > 0,
  };
}

export async function purgeVisitorTrackingByIp(ipAddress) {
  const candidates = getIpCandidates(ipAddress);
  if (candidates.length === 0) {
    return {
      sessionDeleted: 0,
      eventDeleted: 0,
      trackingEventDeleted: 0,
    };
  }

  await connectToDatabase();
  const [sessionResult, eventResult] = await Promise.all([
    VisitorSession.deleteMany({ "visitor.ipAddress": { $in: candidates } }),
    VisitorEvent.deleteMany({ "visitor.ipAddress": { $in: candidates } }),
  ]);

  let trackingEventDeleted = 0;
  const pool = getTrackingPool();
  if (pool) {
    try {
      const result = await pool.query(
        `DELETE FROM events WHERE lower(coalesce(metadata->>'ipAddress','')) = ANY($1::text[])`,
        [candidates.map((value) => value.toLowerCase())],
      );
      trackingEventDeleted = Number(result?.rowCount) || 0;
    } catch {
      // Ignore tracking DB cleanup failures to avoid blocking exclusion flow.
    }
  }

  return {
    sessionDeleted: Number(sessionResult?.deletedCount) || 0,
    eventDeleted: Number(eventResult?.deletedCount) || 0,
    trackingEventDeleted,
  };
}

export async function upsertExcludedTrackingIp({ ipAddress, note = "", admin = null }) {
  const normalizedIp = normalizeIpAddress(ipAddress);
  if (!normalizedIp) {
    return {
      success: false,
      message: "Valid IP address is required.",
    };
  }

  const cleanupStats = await purgeVisitorTrackingByIp(normalizedIp);

  await connectToDatabase();
  const doc = await TrackingIpExclusion.findOneAndUpdate(
    { ipAddress: normalizedIp },
    {
      $set: {
        ipAddress: normalizedIp,
        note: normalizeText(note),
        addedBy: {
          id: normalizeText(admin?.id),
          name: normalizeText(admin?.name),
          email: normalizeText(admin?.email),
          role: normalizeText(admin?.role),
        },
        cleanupStats,
        lastCleanupAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  ).lean();

  await refreshExcludedIpCache({ force: true });

  return {
    success: true,
    item: {
      id: doc?._id?.toString?.() || "",
      ipAddress: normalizeIpAddress(doc?.ipAddress),
      note: normalizeText(doc?.note),
      addedBy: {
        id: normalizeText(doc?.addedBy?.id),
        name: normalizeText(doc?.addedBy?.name),
        email: normalizeText(doc?.addedBy?.email),
        role: normalizeText(doc?.addedBy?.role),
      },
      cleanupStats: {
        sessionDeleted: Number(doc?.cleanupStats?.sessionDeleted) || 0,
        eventDeleted: Number(doc?.cleanupStats?.eventDeleted) || 0,
        trackingEventDeleted: Number(doc?.cleanupStats?.trackingEventDeleted) || 0,
      },
      lastCleanupAt: doc?.lastCleanupAt ? new Date(doc.lastCleanupAt).toISOString() : "",
      createdAt: doc?.createdAt ? new Date(doc.createdAt).toISOString() : "",
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
    },
  };
}
