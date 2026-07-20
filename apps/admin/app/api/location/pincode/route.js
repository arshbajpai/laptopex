import { NextResponse } from "next/server";
import { normalizePincode } from "@/utils/checkoutRules";

export const dynamic = "force-dynamic";

function normalizeCity(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function pickCity(postOffice) {
  if (!postOffice || typeof postOffice !== "object") {
    return "";
  }

  return normalizeCity(
    postOffice.District || postOffice.Division || postOffice.Block || postOffice.Name || "",
  );
}

function pickState(postOffice) {
  return normalizeCity(postOffice?.State || postOffice?.Circle || "");
}

export async function GET(request) {
  const rawPincode = request.nextUrl.searchParams.get("pincode");
  const pincode = normalizePincode(rawPincode);

  if (!pincode) {
    return NextResponse.json(
      { success: false, message: "A valid 6 digit pincode is required." },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: "Failed to fetch city from pincode." },
        { status: 502 },
      );
    }

    const payload = await response.json().catch(() => []);
    const firstResult = Array.isArray(payload) ? payload[0] : null;
    const postOffice = Array.isArray(firstResult?.PostOffice) ? firstResult.PostOffice[0] : null;
    const city = pickCity(postOffice);
    const state = pickState(postOffice);

    if (!city || !state) {
      return NextResponse.json(
        { success: false, message: "City or state not found for this pincode." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        city,
        state,
        pincode,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch city from pincode." },
      { status: 500 },
    );
  }
}
