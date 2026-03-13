import { NextRequest } from "next/server";

function normalizeBaseUrl(url) {
  return url ? url.replace(/\/+$/, "") : "";
}

export function getApiBaseUrl() {
  const envBaseUrl = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL,
  );
  if (envBaseUrl) {
    return envBaseUrl;
  }

  const runtimePort = String(process.env.PORT || "3000").trim();
  return `http://localhost:${runtimePort}`;
}

function isGetRequest(options = {}) {
  const method = String(options?.method || "GET").toUpperCase();
  return method === "GET";
}

function shouldPreferLocalApiFallback(options = {}) {
  if (!isGetRequest(options) || typeof window !== "undefined") {
    return false;
  }

  const envBaseUrl = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL,
  );

  if (!envBaseUrl) {
    return true;
  }

  return /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(envBaseUrl);
}

function createLocalRouteRequest(endpoint, options = {}) {
  const requestUrl = `http://localhost:3000${endpoint}`;
  return new NextRequest(requestUrl, {
    method: String(options?.method || "GET").toUpperCase(),
    headers: options?.headers,
  });
}

function buildRouteContext(params = {}) {
  return Object.keys(params).length > 0 ? { params } : undefined;
}

function decodeRouteParam(value) {
  try {
    return decodeURIComponent(String(value || "").trim());
  } catch {
    return String(value || "").trim();
  }
}

function matchDynamicEndpoint(endpoint, pattern) {
  const pathname = String(endpoint || "").split("?")[0];
  const match = pathname.match(pattern);
  return match ? match.slice(1).map((item) => decodeRouteParam(item)) : null;
}

async function executeLocalRouteGet(routeModule, endpoint, options = {}, context = undefined) {
  if (typeof routeModule?.GET !== "function") {
    return null;
  }

  const request = createLocalRouteRequest(endpoint, options);
  const response = context ? await routeModule.GET(request, context) : await routeModule.GET(request);
  if (!response?.ok) {
    return null;
  }

  return response.json();
}

async function tryLocalApiFallback(endpoint, options = {}) {
  if (!isGetRequest(options)) {
    return null;
  }

  try {
    if (endpoint === "/api/settings/shared-modules") {
      const routeModule = await import("@/app/api/settings/shared-modules/route.js");
      return executeLocalRouteGet(routeModule, endpoint);
    }

    if (endpoint === "/api/settings/footer") {
      const routeModule = await import("@/app/api/settings/footer/route.js");
      return executeLocalRouteGet(routeModule, endpoint);
    }

    if (endpoint.startsWith("/api/google-reviews")) {
      const routeModule = await import("@/app/api/google-reviews/route.js");
      return executeLocalRouteGet(routeModule, endpoint);
    }

    if (endpoint.startsWith("/api/instagram-feed")) {
      const routeModule = await import("@/app/api/instagram-feed/route.js");
      return executeLocalRouteGet(routeModule, endpoint);
    }

    if (endpoint.startsWith("/api/product-datasets/")) {
      const routeModule = await import("@/app/api/product-datasets/[slug]/route.js");
      const matches = matchDynamicEndpoint(endpoint, /^\/api\/product-datasets\/([^/?#]+)$/i);
      if (!matches) {
        return null;
      }
      return executeLocalRouteGet(routeModule, endpoint, options, buildRouteContext({ slug: matches[0] }));
    }

    if (endpoint === "/api/product-datasets") {
      const routeModule = await import("@/app/api/product-datasets/route.js");
      return executeLocalRouteGet(routeModule, endpoint, options);
    }

    if (endpoint.startsWith("/api/products/")) {
      const routeModule = await import("@/app/api/products/[slug]/route.js");
      const matches = matchDynamicEndpoint(endpoint, /^\/api\/products\/([^/?#]+)$/i);
      if (!matches) {
        return null;
      }
      return executeLocalRouteGet(routeModule, endpoint, options, buildRouteContext({ slug: matches[0] }));
    }

    if (endpoint.startsWith("/api/products")) {
      const routeModule = await import("@/app/api/products/route.js");
      return executeLocalRouteGet(routeModule, endpoint, options);
    }

    if (endpoint.startsWith("/api/pages/")) {
      const routeModule = await import("@/app/api/pages/[slug]/route.js");
      const matches = matchDynamicEndpoint(endpoint, /^\/api\/pages\/([^/?#]+)$/i);
      if (!matches) {
        return null;
      }
      return executeLocalRouteGet(routeModule, endpoint, options, buildRouteContext({ slug: matches[0] }));
    }

    if (endpoint.startsWith("/api/categories")) {
      const routeModule = await import("@/app/api/categories/route.js");
      return executeLocalRouteGet(routeModule, endpoint, options);
    }

    if (endpoint.startsWith("/api/city-pages/")) {
      const routeModule = await import("@/app/api/city-pages/[slug]/route.js");
      const matches = matchDynamicEndpoint(endpoint, /^\/api\/city-pages\/([^/?#]+)$/i);
      if (!matches) {
        return null;
      }
      return executeLocalRouteGet(routeModule, endpoint, options, buildRouteContext({ slug: matches[0] }));
    }

    if (endpoint.startsWith("/api/blogs/") && endpoint.includes("/comments")) {
      const routeModule = await import("@/app/api/blogs/[slug]/comments/route.js");
      const matches = matchDynamicEndpoint(endpoint, /^\/api\/blogs\/([^/?#]+)\/comments$/i);
      if (!matches) {
        return null;
      }
      return executeLocalRouteGet(routeModule, endpoint, options, buildRouteContext({ slug: matches[0] }));
    }

    if (endpoint.startsWith("/api/blogs/")) {
      const routeModule = await import("@/app/api/blogs/[slug]/route.js");
      const matches = matchDynamicEndpoint(endpoint, /^\/api\/blogs\/([^/?#]+)$/i);
      if (!matches) {
        return null;
      }
      return executeLocalRouteGet(routeModule, endpoint, options, buildRouteContext({ slug: matches[0] }));
    }

    if (endpoint.startsWith("/api/blogs")) {
      const routeModule = await import("@/app/api/blogs/route.js");
      return executeLocalRouteGet(routeModule, endpoint, options);
    }

    if (endpoint.startsWith("/api/modules/cities")) {
      const routeModule = await import("@/app/api/modules/cities/route.js");
      return executeLocalRouteGet(routeModule, endpoint, options);
    }
  } catch {
    return null;
  }

  return null;
}

export async function fetchFromApi(path, options = {}) {
  const endpoint = path.startsWith("/") ? path : `/${path}`;
  const baseUrl = getApiBaseUrl();
  const requestUrl = `${baseUrl}${endpoint}`;
  const method = String(options?.method || "GET").toUpperCase();
  const requestOptions = {
    ...options,
    cache: options?.cache || (method === "GET" ? "force-cache" : "no-store"),
  };

  if (shouldPreferLocalApiFallback(options)) {
    const fallbackPayload = await tryLocalApiFallback(endpoint, options);
    if (fallbackPayload) {
      return fallbackPayload;
    }
  }

  try {
    const response = await fetch(requestUrl, requestOptions);

    if (!response.ok) {
      return null;
    }

    return response.json();
  } catch {
    const fallbackPayload = await tryLocalApiFallback(endpoint, options);
    return fallbackPayload;
  }
}
