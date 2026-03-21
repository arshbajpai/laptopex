import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import CityModule from "@/models/CityModule";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildCityModulePayload, isValidObjectId } from "@/utils/cityModulePayload";

function getCityModuleId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityModuleId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city module id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const city = await CityModule.findById(id).lean();
    if (!city) {
      return NextResponse.json(
        { success: false, message: "City module entry not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, city });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch city module entry." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityModuleId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city module id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildCityModulePayload(body, { partial: true });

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

    const city = await CityModule.findById(id);
    if (!city) {
      return NextResponse.json(
        { success: false, message: "City module entry not found." },
        { status: 404 },
      );
    }

    Object.assign(city, payloadResult.value);
    await city.save();

    return NextResponse.json({
      success: true,
      message: "City module entry updated successfully.",
      city: city.toObject(),
    });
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
      { success: false, message: "Failed to update city module entry." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCityModuleId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid city module id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const city = await CityModule.findById(id);
    if (!city) {
      return NextResponse.json(
        { success: false, message: "City module entry not found." },
        { status: 404 },
      );
    }

    if (city.isDeleted) {
      return NextResponse.json({
        success: true,
        message: "City module entry is already deleted.",
      });
    }

    city.isDeleted = true;
    await city.save();

    return NextResponse.json({
      success: true,
      message: "City module entry soft-deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete city module entry." },
      { status: 500 },
    );
  }
}
