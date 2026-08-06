import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;
const PRODUCTION_DB_NAME = "laptopex";
const DEV_ALLOWED_DB_NAMES = new Set([PRODUCTION_DB_NAME, "laptopex_old"]);
const MONGODB_DB = (process.env.MONGODB_DB || PRODUCTION_DB_NAME).trim();

const globalCache = globalThis;

if (!globalCache.__mongooseCache) {
  globalCache.__mongooseCache = { conn: null, promise: null };
}

const cached = globalCache.__mongooseCache;

// `next build` sets NEXT_PHASE=phase-production-build. During a build we can
// afford to wait out a slow Atlas handshake — the alternative is a build that
// drops hundreds of pages. At runtime we must keep failing fast instead, or a
// database blip would leave user requests hanging for half a minute.
const IS_BUILD_PHASE = process.env.NEXT_PHASE === "phase-production-build";
const CONNECT_TIMEOUT_MS = IS_BUILD_PHASE ? 30000 : 8000;

const CONNECTION_OPTIONS = {
  dbName: MONGODB_DB,
  autoIndex: process.env.NODE_ENV !== "production",
  bufferCommands: false,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
  connectTimeoutMS: CONNECT_TIMEOUT_MS,
  socketTimeoutMS: IS_BUILD_PHASE ? 45000 : 20000,
  family: 4,
};

function createConnectionPromise() {
  mongoose.set("strictQuery", true);

  return mongoose.connect(MONGODB_URI, CONNECTION_OPTIONS);
}

function assertDatabaseSafety() {
  const isProduction = process.env.NODE_ENV === "production";
  const allowedDbNames = isProduction ? new Set([PRODUCTION_DB_NAME]) : DEV_ALLOWED_DB_NAMES;
  const normalizedDb = String(MONGODB_DB || "").trim().toLowerCase();
  if (!allowedDbNames.has(normalizedDb)) {
    throw new Error(
      `Unsafe database configuration. MONGODB_DB "${MONGODB_DB}" is not allowed for NODE_ENV="${process.env.NODE_ENV}".`,
    );
  }

  const uri = String(MONGODB_URI || "");
  const uriPathMatch = uri.match(/mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/i);
  const uriDbName = uriPathMatch?.[1] ? decodeURIComponent(uriPathMatch[1]).trim() : "";
  if (uriDbName && !allowedDbNames.has(uriDbName.toLowerCase())) {
    throw new Error(
      `Unsafe Mongo URI database path "${uriDbName}" for NODE_ENV="${process.env.NODE_ENV}".`,
    );
  }
}

function isServerSelectionError(error) {
  return (
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""))
  );
}

export async function connectToDatabase() {
  if (!MONGODB_URI) {
    throw new Error("Please define MONGODB_URI in your environment variables.");
  }
  assertDatabaseSafety();

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (cached.conn && mongoose.connection.readyState !== 1) {
    cached.conn = null;
  }

  if (!cached.promise) {
    cached.promise = createConnectionPromise();
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    if (isServerSelectionError(error)) {
      cached.promise = null;
      cached.conn = null;
      throw error;
    }

    cached.promise = null;
    cached.conn = null;

    // Retry once in-process to recover from stale rejected promise cache.
    cached.promise = createConnectionPromise();
    try {
      cached.conn = await cached.promise;
      return cached.conn;
    } catch (retryError) {
      cached.promise = null;
      cached.conn = null;
      throw retryError;
    }
  }
}

export default connectToDatabase;
