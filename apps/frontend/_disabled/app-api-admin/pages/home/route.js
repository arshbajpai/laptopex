import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildHomePagePayload } from "@/utils/homePagePayload";
import { resolveHomePageDataFromSettings } from "@/config/home-page-defaults";
import { HOME_PAGE_STATIC_TAG } from "@/utils/cacheTags";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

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

function isNonEmptyObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0);
}

function toAdminHomePageResponse(settings) {
  const resolved = resolveHomePageDataFromSettings(settings, { isAdmin: true });

  return {
    success: true,
    draft: resolved.draft,
    published: resolved.published,
    hasPublished: resolved.hasPublished,
    draftUpdatedAt: settings?.homePageDraftUpdatedAt || null,
    publishedAt: settings?.homePagePublishedAt || null,
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    return NextResponse.json(toAdminHomePageResponse(settings));
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch home page content.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildHomePagePayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const settings = await Settings.findOneAndUpdate(
      {},
      {
        $set: {
          homePageDraft: payloadResult.value,
          homePageDraftUpdatedAt: new Date(),
        },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      ...toAdminHomePageResponse(settings),
      message: "Home page draft saved successfully.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to save home page draft.");
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json().catch(() => ({}));
    await connectToDatabase();
    const currentSettings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();

    let publishPayload = null;
    if (isNonEmptyObject(body) || isNonEmptyObject(body?.homePage)) {
      const payloadResult = buildHomePagePayload(body);
      if (payloadResult.error) {
        return NextResponse.json(
          { success: false, message: payloadResult.error },
          { status: 400 },
        );
      }
      publishPayload = payloadResult.value;
    } else if (isNonEmptyObject(currentSettings?.homePageDraft)) {
      publishPayload = currentSettings.homePageDraft;
    } else {
      const payloadResult = buildHomePagePayload({});
      publishPayload = payloadResult.value;
    }

    const now = new Date();

    const settings = await Settings.findOneAndUpdate(
      {},
      {
        $set: {
          homePageDraft: publishPayload,
          homePagePublished: publishPayload,
          homePageDraftUpdatedAt: now,
          homePagePublishedAt: now,
        },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    await revalidateAndWarmStaticPaths(request, {
      paths: ["/"],
      tags: [HOME_PAGE_STATIC_TAG],
      warm: false,
    });

    return NextResponse.json({
      ...toAdminHomePageResponse(settings),
      message: "Home page published successfully.",
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to publish home page.");
  }
}
