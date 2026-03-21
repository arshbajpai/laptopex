import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Redirect from "@/models/Redirect";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canManageSeoRedirects } from "@/config/user-access";
import {
  invalidateRedirectCache,
  toRedirectPayload,
  validateRedirectInput,
} from "@/utils/seoRedirects";

function normalizeText(value) {
  return String(value || "").trim();
}

function getRedirectId(params) {
  return normalizeText(params?.id);
}

function ensureSeoPermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!canManageSeoRedirects(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage redirects." },
      { status: 403 },
    );
  }

  return null;
}

async function updateRedirect(request, params) {
  const id = getRedirectId(params);
  if (!id) {
    return NextResponse.json(
      { success: false, message: "Invalid redirect id." },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => ({}));
  await connectToDatabase();
  const existing = await Redirect.findById(id).lean();
  if (!existing) {
    return NextResponse.json(
      { success: false, message: "Redirect not found." },
      { status: 404 },
    );
  }

  const mergedInput = {
    oldUrl: body?.oldUrl ?? existing.oldUrl,
    newUrl: body?.newUrl ?? existing.newUrl,
    redirectType: body?.redirectType ?? existing.redirectType,
    status: body?.status ?? existing.status,
  };

  const validation = await validateRedirectInput(mergedInput, { excludeId: id });
  if (validation.errors.length > 0) {
    return NextResponse.json(
      {
        success: false,
        message: validation.errors[0],
        errors: validation.errors,
        warnings: validation.warnings,
      },
      { status: 400 },
    );
  }

  const updated = await Redirect.findByIdAndUpdate(
    id,
    {
      $set: {
        oldUrl: validation.value.oldUrl,
        newUrl: validation.value.newUrl,
        redirectType: validation.value.redirectType,
        status: validation.value.status,
      },
    },
    { returnDocument: "after" },
  ).lean();

  if (!updated) {
    return NextResponse.json(
      { success: false, message: "Redirect not found." },
      { status: 404 },
    );
  }

  invalidateRedirectCache();
  return NextResponse.json(
    {
      success: true,
      message: "Redirect updated successfully.",
      redirect: toRedirectPayload(updated),
      warnings: validation.warnings,
    },
    { status: 200 },
  );
}

export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureSeoPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    return await updateRedirect(request, params);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Old URL already exists." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update redirect." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  return PATCH(request, { params });
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureSeoPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const id = getRedirectId(params);
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Invalid redirect id." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const deleted = await Redirect.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { success: false, message: "Redirect not found." },
        { status: 404 },
      );
    }

    invalidateRedirectCache();
    return NextResponse.json(
      { success: true, message: "Redirect deleted successfully." },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete redirect." },
      { status: 500 },
    );
  }
}
