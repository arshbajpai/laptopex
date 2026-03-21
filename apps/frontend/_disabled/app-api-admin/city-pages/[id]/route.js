import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildCityPagePayload, isValidObjectId } from "@/utils/cmsPayload";
import { getRendererTemplateKeyByTemplateId } from "@/config/city-page-cms";
import { getCityPageStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

function getCityPageId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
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

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityPageId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city page id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const cityPage = await CityPage.findById(id).lean();
    if (!cityPage) {
      return NextResponse.json(
        { success: false, message: "City page not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, cityPage });
  } catch (error) {
    return handleDatabaseError(error, "Failed to fetch city page.");
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityPageId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city page id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildCityPagePayload(body, { partial: true });
    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    if (Object.keys(payloadResult.value).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields provided for update." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const cityPage = await CityPage.findById(id);
    if (!cityPage) {
      return NextResponse.json(
        { success: false, message: "City page not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = getCityPageStaticPaths(cityPage.toObject());
    if (payloadResult.value.templateId) {
      payloadResult.value.templateKey =
        payloadResult.value.templateKey ||
        getRendererTemplateKeyByTemplateId(payloadResult.value.templateId) ||
        cityPage.templateKey;
    }

    if (payloadResult.value.status !== undefined) {
      if (payloadResult.value.status === "public" && !cityPage.publishedAt) {
        payloadResult.value.publishedAt = new Date();
      }
      if (payloadResult.value.status === "draft") {
        payloadResult.value.publishedAt = null;
      }
    }

    Object.assign(cityPage, payloadResult.value);
    await cityPage.save();
    await revalidateAndWarmStaticPaths(request, {
      paths:
        cityPage.status === "public" && !cityPage.isDeleted
          ? [...previousStaticPaths, ...getCityPageStaticPaths(cityPage.toObject())]
          : previousStaticPaths,
      warm: false,
    });

    return NextResponse.json({
      success: true,
      message: "City page updated successfully.",
      cityPage: cityPage.toObject(),
    });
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

    return handleDatabaseError(error, "Failed to update city page.");
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityPageId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city page id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const cityPage = await CityPage.findById(id);
    if (!cityPage) {
      return NextResponse.json(
        { success: false, message: "City page not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = getCityPageStaticPaths(cityPage.toObject());
    if (!cityPage.isDeleted) {
      cityPage.isDeleted = true;
      await cityPage.save();
    }
    await revalidateAndWarmStaticPaths(request, {
      paths: previousStaticPaths,
      warm: false,
    });

    return NextResponse.json({
      success: true,
      message: "City page deleted successfully.",
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to delete city page.");
  }
}

