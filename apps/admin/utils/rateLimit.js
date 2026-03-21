const GLOBAL_KEY = "__laptopex_rate_limit_buckets__";

function getStore() {
  if (!globalThis[GLOBAL_KEY]) {
    globalThis[GLOBAL_KEY] = new Map();
  }
  return globalThis[GLOBAL_KEY];
}

export function consumeRateLimit({ key, limit, windowMs }) {
  const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Number(limit)) : 5;
  const safeWindowMs =
    Number.isFinite(Number(windowMs)) ? Math.max(1000, Number(windowMs)) : 60_000;
  const now = Date.now();
  const store = getStore();

  for (const [bucketKey, bucket] of store.entries()) {
    if (now - bucket.windowStart >= safeWindowMs * 2) {
      store.delete(bucketKey);
    }
  }

  const bucket = store.get(key);
  if (!bucket || now - bucket.windowStart >= safeWindowMs) {
    store.set(key, {
      count: 1,
      windowStart: now,
    });
    return {
      allowed: true,
      remaining: safeLimit - 1,
      retryAfterSeconds: 0,
    };
  }

  if (bucket.count >= safeLimit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((safeWindowMs - (now - bucket.windowStart)) / 1000),
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  bucket.count += 1;
  store.set(key, bucket);

  return {
    allowed: true,
    remaining: Math.max(0, safeLimit - bucket.count),
    retryAfterSeconds: 0,
  };
}

