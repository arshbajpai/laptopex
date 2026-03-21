import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityModule from "@/models/CityModule";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildCityModulePayload } from "@/utils/cityModulePayload";

function parseBooleanParam(value) {
  if (value === null) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }

  return null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildCityModulePayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const created = await CityModule.create(payloadResult.value);
    const city = await CityModule.findById(created._id).lean();

    return NextResponse.json(
      { success: true, message: "City module entry created successfully.", city },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create city module entry." },
      { status: 500 },
    );
  }
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const includeDeleted = parseBooleanParam(searchParams.get("includeDeleted"));

    if (includeDeleted === null) {
      return NextResponse.json(
        { success: false, message: "includeDeleted must be true or false." },
        { status: 400 },
      );
    }

    const filter = {};
    if (!includeDeleted) {
      filter.isDeleted = false;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ cityName: regex }, { href: regex }];
    }

    await connectToDatabase();

    const cities = await CityModule.find(filter).sort({ createdAt: -1 }).lean();

    return NextResponse.json({ success: true, cities });
  } catch (error) {
    console.error("GET /api/admin/modules/cities failed", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch city module entries." },
      { status: 500 },
    );
  }
}
