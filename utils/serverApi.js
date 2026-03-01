import { headers } from "next/headers";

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

  try {
    const headerStore = headers();
    const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
    const proto =
      headerStore.get("x-forwarded-proto") ||
      (process.env.NODE_ENV === "production" ? "https" : "http");

    if (host) {
      return `${proto}://${host}`;
    }
  } catch {
    return "http://localhost:3000";
  }

  return "http://localhost:3000";
}

export async function fetchFromApi(path, options = {}) {
  const endpoint = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
    cache: "no-store",
    ...options,
  });

  if (!response.ok) {
    return null;
  }

  return response.json();
}
