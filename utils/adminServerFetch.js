import { headers } from "next/headers";
import { getApiBaseUrl } from "@/utils/serverApi";

function getRequestCookieHeader() {
  try {
    return headers().get("cookie") || "";
  } catch {
    return "";
  }
}

export async function fetchAdminApi(path) {
  const endpoint = path.startsWith("/") ? path : `/${path}`;
  try {
    const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        cookie: getRequestCookieHeader(),
      },
    });

    if (!response.ok) {
      return null;
    }

    return response.json();
  } catch {
    return null;
  }
}
