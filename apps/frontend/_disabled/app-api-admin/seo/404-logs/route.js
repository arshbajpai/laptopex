import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import NotFoundLog from "@/models/NotFoundLog";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canManageSeoRedirects } from "@/config/user-access";
import Redirect from "@/models/Redirect";
import {
  invalidateRedirectCache,
  normalizeRedirectPath,
  toRedirectPayload,
  validateRedirectInput,
} from "@/utils/seoRedirects";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 200;

function normalizeText(value) {
  return String(value || "").trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInt(value, fallback, fieldName) {
  if (value === null) {
    return { value: fallback };
  }

  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return { error: `${fieldName} must be a positive integer.` };
  }

  return { value: parsed };
}

function ensureSeoPermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!canManageSeoRedirects(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage 404 logs." },
      { status: 403 },
    );
  }

  return null;
}

function to404LogPayload(doc) {
  return {
    id: doc?._id?.toString?.() || "",
    url: normalizeRedirectPath(doc?.url),
    hits: Number(doc?.hits) || 0,
    lastHit: doc?.lastHit ? new Date(doc.lastHit).toISOString() : "",
    createdAt: doc?.createdAt ? new Date(doc.createdAt).toISOString() : "",
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureSeoPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const pageResult = parsePositiveInt(searchParams.get("page"), 1, "page");
    const limitResult = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT, "limit");
    if (pageResult.error || limitResult.error) {
      return NextResponse.json(
        { success: false, message: pageResult.error || limitResult.error },
        { status: 400 },
      );
    }

    const page = pageResult.value;
    const limit = Math.min(limitResult.value, MAX_LIMIT);
    const skip = (page - 1) * limit;
    const search = normalizeText(searchParams.get("search"));

    const query = {};
    if (search) {
      query.url = new RegExp(escapeRegex(search), "i");
    }

    await connectToDatabase();
    const [docs, totalCount] = await Promise.all([
      NotFoundLog.find(query).sort({ hits: -1, lastHit: -1 }).skip(skip).limit(limit).lean(),
      NotFoundLog.countDocuments(query),
    ]);

    return NextResponse.json(
      {
        success: true,
        logs: docs.map(to404LogPayload),
        totalCount,
        totalPages: totalCount === 0 ? 0 : Math.ceil(totalCount / limit),
        currentPage: page,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch 404 logs." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureSeoPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const mode = normalizeText(body?.mode).toLowerCase();

    if (mode !== "convert_to_redirect") {
      return NextResponse.json(
        { success: false, message: "Invalid mode. Use convert_to_redirect." },
        { status: 400 },
      );
    }

    const oldUrl = normalizeRedirectPath(body?.oldUrl || body?.url);
    const validation = await validateRedirectInput({
      oldUrl,
      newUrl: body?.newUrl,
      redirectType: body?.redirectType || 301,
      status: body?.status || "active",
    });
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

    await connectToDatabase();
    const created = await Redirect.create({
      oldUrl: validation.value.oldUrl,
      newUrl: validation.value.newUrl,
      redirectType: validation.value.redirectType,
      status: validation.value.status,
      hitsCount: 0,
      createdBy: auth.admin.id || null,
    });

    await NotFoundLog.deleteOne({ url: validation.value.oldUrl });
    invalidateRedirectCache();

    return NextResponse.json(
      {
        success: true,
        message: "404 URL converted to redirect successfully.",
        redirect: toRedirectPayload(created.toObject()),
        warnings: validation.warnings,
      },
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
        { success: false, message: "Old URL already exists." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to convert 404 URL to redirect." },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureSeoPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const id = normalizeText(searchParams.get("id"));
    await connectToDatabase();

    if (id) {
      await NotFoundLog.deleteOne({ _id: id });
      return NextResponse.json(
        { success: true, message: "404 log deleted successfully." },
        { status: 200 },
      );
    }

    await NotFoundLog.deleteMany({});
    return NextResponse.json(
      { success: true, message: "All 404 logs cleared successfully." },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete 404 logs." },
      { status: 500 },
    );
  }
}
