import { NextResponse } from "next/server";
import { normalizePincode } from "@/utils/checkoutRules";

export const dynamic = "force-dynamic";

function normalizeCity(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function pickCity(payload) {
  return normalizeCity(
    payload?.city ||
      payload?.locality ||
      payload?.principalSubdivision ||
      payload?.localityInfo?.administrative?.[2]?.name ||
      payload?.localityInfo?.administrative?.[1]?.name ||
      "",
  );
}

export async function GET(request) {
  const latitude = Number(request.nextUrl.searchParams.get("lat"));
  const longitude = Number(request.nextUrl.searchParams.get("lng"));

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return NextResponse.json(
      { success: false, message: "lat and lng query params are required." },
      { status: 400 },
    );
  }

  const endpoint = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  endpoint.searchParams.set("latitude", String(latitude));
  endpoint.searchParams.set("longitude", String(longitude));
  endpoint.searchParams.set("localityLanguage", "en");

  try {
    const response = await fetch(endpoint.toString(), {
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: "Failed to reverse geocode location." },
        { status: 502 },
      );
    }

    const payload = await response.json().catch(() => ({}));
    const city = pickCity(payload);
    const pincode = normalizePincode(payload?.postcode);

    if (!city || !pincode) {
      return NextResponse.json(
        { success: false, message: "GPS location data is incomplete." },
        { status: 422 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        location: {
          city,
          pincode,
          locationSource: "gps",
        },
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to reverse geocode location." },
      { status: 500 },
    );
  }
}
