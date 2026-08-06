import connectToDatabase from "@/lib/mongodb";

/**
 * Guard rails for generateStaticParams() on DB-driven routes.
 *
 * These routes get their slug list from MongoDB at build time. They used to
 * swallow every failure with `catch { return [] }`, which meant a build run while
 * the database was unreachable still reported success — it just quietly produced
 * ~78 pages instead of 400+. Nothing surfaced the difference, so a short-lived
 * network blip could ship a mostly-unprerendered site.
 *
 * Now a connection failure aborts the build with an explicit message, after
 * retrying enough times to ride out a transient hiccup.
 *
 * Escape hatch: set ALLOW_PARTIAL_STATIC_BUILD=1 to restore the old lenient
 * behaviour (warn, return an empty list, keep building). Use it only when you
 * knowingly want a build without database access.
 */

const CONNECT_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = [2000, 5000];

function partialBuildAllowed() {
  return String(process.env.ALLOW_PARTIAL_STATIC_BUILD || "") === "1";
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Connect for build-time param generation, retrying transient failures.
 * @throws when every attempt fails and partial builds are not explicitly allowed
 */
export async function connectForStaticParams(routeLabel) {
  let lastError = null;

  for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt += 1) {
    try {
      await connectToDatabase();
      return true;
    } catch (error) {
      lastError = error;
      if (attempt < CONNECT_ATTEMPTS) {
        const wait = RETRY_BACKOFF_MS[attempt - 1] ?? 5000;
        console.warn(
          `[staticParams:${routeLabel}] database connection attempt ${attempt}/${CONNECT_ATTEMPTS} ` +
            `failed (${lastError?.message || "unknown error"}). Retrying in ${wait}ms…`,
        );
        await sleep(wait);
      }
    }
  }

  const detail = lastError?.message || "unknown error";

  if (partialBuildAllowed()) {
    console.warn(
      `\n[staticParams:${routeLabel}] DATABASE UNREACHABLE after ${CONNECT_ATTEMPTS} attempts: ${detail}\n` +
        "ALLOW_PARTIAL_STATIC_BUILD=1 is set, so the build continues WITHOUT this route's pages.\n" +
        "Those URLs will be rendered on demand instead of prerendered.\n",
    );
    return false;
  }

  throw new Error(
    `Build aborted while generating static params for "${routeLabel}".\n` +
      `MongoDB was unreachable after ${CONNECT_ATTEMPTS} attempts: ${detail}\n\n` +
      "This route's page list comes from the database. Continuing would produce a build with " +
      "only the hardcoded routes (~78 pages) instead of the full site (400+), and nothing in the " +
      "build output would flag the difference.\n\n" +
      "Fix the connection (check the Atlas IP allowlist and MONGODB_URI) and build again.\n" +
      "To build intentionally without the database, set ALLOW_PARTIAL_STATIC_BUILD=1.",
  );
}

/**
 * Sanity-check the generated list. A reachable-but-empty result means we are
 * pointed at the wrong database, or every row is soft-deleted — either way the
 * build would silently drop the whole route.
 */
export function assertStaticParams(routeLabel, params, { minimum = 1 } = {}) {
  const list = Array.isArray(params) ? params : [];

  if (list.length >= minimum) {
    console.log(`[staticParams:${routeLabel}] ${list.length} pages queued for prerender.`);
    return list;
  }

  if (partialBuildAllowed()) {
    console.warn(
      `[staticParams:${routeLabel}] only ${list.length} params (expected at least ${minimum}). ` +
        "Continuing because ALLOW_PARTIAL_STATIC_BUILD=1.",
    );
    return list;
  }

  throw new Error(
    `Build aborted while generating static params for "${routeLabel}".\n` +
      `The database connected but returned ${list.length} pages (expected at least ${minimum}).\n\n` +
      "That usually means MONGODB_DB points at the wrong database, or the rows are soft-deleted / " +
      "not marked public.\n\n" +
      "To build intentionally with an empty list, set ALLOW_PARTIAL_STATIC_BUILD=1.",
  );
}
