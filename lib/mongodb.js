import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;
const EXPECTED_DB_NAME = "laptopex";
const MONGODB_DB = (process.env.MONGODB_DB || EXPECTED_DB_NAME).trim();

const globalCache = globalThis;

if (!globalCache.__mongooseCache) {
  globalCache.__mongooseCache = { conn: null, promise: null };
}

const cached = globalCache.__mongooseCache;

const CONNECTION_OPTIONS = {
  dbName: MONGODB_DB,
  autoIndex: process.env.NODE_ENV !== "production",
  bufferCommands: false,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 8000,
  connectTimeoutMS: 8000,
  socketTimeoutMS: 20000,
  family: 4,
};

function createConnectionPromise() {
  mongoose.set("strictQuery", true);

  return mongoose.connect(MONGODB_URI, CONNECTION_OPTIONS);
}

function assertDatabaseSafety() {
  const normalizedDb = String(MONGODB_DB || "").trim().toLowerCase();
  if (normalizedDb !== EXPECTED_DB_NAME) {
    throw new Error(
      `Unsafe database configuration. MONGODB_DB must be "${EXPECTED_DB_NAME}", received "${MONGODB_DB}".`,
    );
  }

  const uri = String(MONGODB_URI || "");
  const uriPathMatch = uri.match(/mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/i);
  const uriDbName = uriPathMatch?.[1] ? decodeURIComponent(uriPathMatch[1]).trim() : "";
  if (uriDbName && uriDbName.toLowerCase() !== EXPECTED_DB_NAME) {
    throw new Error(
      `Unsafe Mongo URI database path "${uriDbName}". Only "${EXPECTED_DB_NAME}" is allowed.`,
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
