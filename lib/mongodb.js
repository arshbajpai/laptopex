import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB;

const globalCache = globalThis;

if (!globalCache.__mongooseCache) {
  globalCache.__mongooseCache = { conn: null, promise: null };
}

const cached = globalCache.__mongooseCache;

const CONNECTION_OPTIONS = {
  dbName: MONGODB_DB || undefined,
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
