import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Page from "@/models/Page";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildPagePayload } from "@/utils/cmsPayload";
import { getDefaultStaticPageBySlug } from "@/utils/staticPageDefaults";

function getSlug(params) {
  return typeof params?.slug === "string" ? params.slug.trim().toLowerCase() : "";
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

function resolveBodyPayload(body) {
  if (body && typeof body === "object" && body.page && typeof body.page === "object") {
    return body.page;
  }
  return body;
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  const slug = getSlug(params);
  if (!slug) {
    return NextResponse.json({ success: false, message: "Invalid slug." }, { status: 400 });
  }

  try {
    await connectToDatabase();
    const page = await Page.findOne({ slug, isDeleted: false }).lean();
    if (page) {
      return NextResponse.json({
        success: true,
        source: "database",
        page,
      });
    }

    const fallbackPage = getDefaultStaticPageBySlug(slug);
    if (fallbackPage) {
      return NextResponse.json({
        success: true,
        source: "default",
        page: fallbackPage,
      });
    }

    return NextResponse.json({ success: false, message: "Page not found." }, { status: 404 });
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch static page.");
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  const slug = getSlug(params);
  if (!slug) {
    return NextResponse.json({ success: false, message: "Invalid slug." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const payloadResult = buildPagePayload(resolveBodyPayload(body), { partial: false });

    if (payloadResult.error) {
      return NextResponse.json({ success: false, message: payloadResult.error }, { status: 400 });
    }

    await connectToDatabase();

    const updatePayload = {
      ...payloadResult.value,
      slug,
      pageType: "static",
      isDeleted: false,
    };

    const page = await Page.findOneAndUpdate(
      { slug },
      { $set: updatePayload },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Page saved successfully.",
      source: "database",
      page,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }

    return handleDatabaseError(error, "Failed to save static page.");
  }
}

