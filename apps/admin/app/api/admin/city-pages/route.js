import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildCityPagePayload } from "@/utils/cmsPayload";
import {
  buildCityPageDefaultsByTemplateId,
  getCityPageTemplateOptionById,
} from "@/config/city-page-cms";

function parseBooleanParam(value) {
  if (value === null || value === "") {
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

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildCityPagePayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    const templateOption = getCityPageTemplateOptionById(payloadResult.value.templateId);
    if (!templateOption) {
      return NextResponse.json(
        { success: false, message: "Invalid template selected." },
        { status: 400 },
      );
    }

    const defaults = buildCityPageDefaultsByTemplateId(
      payloadResult.value.templateId,
      payloadResult.value.cityName,
    );

    await connectToDatabase();

    const payload = {
      ...payloadResult.value,
      status: "draft",
      templateKey: defaults?.templateKey || payloadResult.value.templateKey || "",
      datasets: payloadResult.value.datasets || defaults?.datasets || {},
      content: payloadResult.value.content || defaults?.content || {},
      happyCustomersPriorityCity:
        payloadResult.value.happyCustomersPriorityCity ?? defaults?.happyCustomersPriorityCity ?? null,
      seo: {
        ...(defaults?.seo || {}),
        ...(payloadResult.value.seo || {}),
      },
    };

    const created = await CityPage.create(payload);
    const cityPage = await CityPage.findById(created._id).lean();

    return NextResponse.json(
      { success: true, message: "City page created in draft successfully.", cityPage },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "City page slug already exists." },
        { status: 409 },
      );
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to create city page.");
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

    const status = searchParams.get("status")?.trim();
    if (status) {
      if (!["draft", "public"].includes(status)) {
        return NextResponse.json(
          { success: false, message: "status must be either draft or public." },
          { status: 400 },
        );
      }
      filter.status = status;
    }

    const templateId = searchParams.get("templateId")?.trim();
    if (templateId) {
      filter.templateId = templateId;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { cityName: regex },
        { slug: regex },
        { happyCustomersPriorityCity: regex },
        { "seo.metaTitle": regex },
      ];
    }

    await connectToDatabase();

    const cityPages = await CityPage.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({ success: true, cityPages });
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch city pages.");
  }
}

