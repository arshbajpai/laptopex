import { NextResponse } from "next/server";
import { normalizePincode } from "@/utils/checkoutRules";
import { getRequestIp } from "@/utils/requestIp";

export const dynamic = "force-dynamic";

function normalizeCity(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function isRoutableIp(value) {
  if (typeof value !== "string") {
    return false;
  }

  const ip = value.trim().toLowerCase();
  if (!ip || ip === "unknown" || ip === "::1" || ip === "127.0.0.1") {
    return false;
  }

  if (ip.startsWith("10.") || ip.startsWith("192.168.")) {
    return false;
  }

  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) {
    return false;
  }

  if (ip.startsWith("fc") || ip.startsWith("fd")) {
    return false;
  }

  return true;
}

function buildProviderUrls(ip) {
  const ipSegment = isRoutableIp(ip) ? `${encodeURIComponent(ip)}/` : "";
  return [
    `https://ipapi.co/${ipSegment}json/`,
    `https://ipwho.is/${isRoutableIp(ip) ? encodeURIComponent(ip) : ""}`,
    `https://ipinfo.io/${ipSegment}json`,
  ];
}

function parseProviderPayload(payload) {
  const city = normalizeCity(payload?.city || payload?.region || "");
  const pincode = normalizePincode(payload?.postal || payload?.zip || payload?.postal_code);

  if (!city || !pincode) {
    return null;
  }

  return {
    city,
    pincode,
    locationSource: "ip",
  };
}

async function resolveLocationFromProviders(ip) {
  const urls = buildProviderUrls(ip);

  for (const endpoint of urls) {
    try {
      const response = await fetch(endpoint, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Laptopex/1.0",
        },
        cache: "no-store",
      });

      if (!response.ok) {
        continue;
      }

      const payload = await response.json().catch(() => ({}));
      if (payload?.success === false) {
        continue;
      }

      const location = parseProviderPayload(payload);
      if (location) {
        return location;
      }
    } catch {
      // Try next provider.
    }
  }

  return null;
}

export async function GET(request) {
  try {
    const requestIp = getRequestIp(request);
    const location = await resolveLocationFromProviders(requestIp);

    if (!location) {
      return NextResponse.json(
        {
          success: false,
          message: "IP location data is unavailable right now.",
          location: null,
        },
        { status: 200 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        location,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "IP location data is unavailable right now.",
        location: null,
      },
      { status: 200 },
    );
  }
}
