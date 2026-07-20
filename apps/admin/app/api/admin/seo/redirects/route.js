import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Redirect from "@/models/Redirect";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canManageSeoRedirects } from "@/config/user-access";
import {
  invalidateRedirectCache,
  normalizeRedirectPath,
  toRedirectPayload,
  validateRedirectInput,
} from "@/utils/seoRedirects";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 200;
const CSV_EXPORT_COLUMNS = [
  "old_url",
  "new_url",
  "redirect_type",
  "status",
  "hits_count",
  "created_at",
  "updated_at",
];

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

function buildRedirectQuery(searchParams) {
  const search = normalizeText(searchParams.get("search"));
  const status = normalizeText(searchParams.get("status")).toLowerCase();
  const type = Number.parseInt(String(searchParams.get("type") || ""), 10);

  const query = {};
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    query.$or = [{ oldUrl: regex }, { newUrl: regex }];
  }
  if (status === "active" || status === "inactive") {
    query.status = status;
  }
  if ([301, 302, 410].includes(type)) {
    query.redirectType = type;
  }

  return query;
}

function csvEscape(value) {
  const normalized = String(value ?? "");
  if (/[",\r\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function toCsvDate(value) {
  if (!value) {
    return "";
  }
  return new Date(value).toISOString();
}

function redirectsToCsv(docs) {
  const lines = [CSV_EXPORT_COLUMNS.join(",")];
  for (const doc of docs) {
    const row = toRedirectPayload(doc);
    lines.push(
      [
        row.oldUrl,
        row.redirectType === 410 ? "" : row.newUrl,
        row.redirectType,
        row.status,
        row.hitsCount,
        toCsvDate(row.createdAt),
        toCsvDate(row.updatedAt),
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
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

function splitCsvLine(line) {
  const values = [];
  let current = "";
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === '"') {
      if (insideQuotes && next === '"') {
        current += '"';
        index += 1;
        continue;
      }
      insideQuotes = !insideQuotes;
      continue;
    }

    if (char === "," && !insideQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values.map((item) => normalizeText(item));
}

function parseCsvRows(csvContent) {
  const text = String(csvContent || "").replace(/^\uFEFF/, "");
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { error: "CSV file is empty." };
  }

  const header = splitCsvLine(lines[0]).map((cell) => cell.toLowerCase());
  const oldIndex = header.indexOf("old_url");
  const newIndex = header.indexOf("new_url");
  const typeIndex = header.indexOf("redirect_type");
  const statusIndex = header.indexOf("status");

  if (oldIndex === -1 || newIndex === -1 || typeIndex === -1) {
    return {
      error: "CSV header must include old_url,new_url,redirect_type columns.",
    };
  }

  const rows = [];
  for (let rowIndex = 1; rowIndex < lines.length; rowIndex += 1) {
    const row = splitCsvLine(lines[rowIndex]);
    rows.push({
      rowNumber: rowIndex + 1,
      oldUrl: row[oldIndex] || "",
      newUrl: row[newIndex] || "",
      redirectType: row[typeIndex] || "301",
      status: statusIndex >= 0 ? row[statusIndex] || "active" : "active",
    });
  }

  return { rows };
}

async function handleBulkUpload(rows, adminId) {
  await connectToDatabase();

  const existingRedirects = await Redirect.find({})
    .select("_id oldUrl")
    .lean();
  const existingByOldUrl = new Map(
    existingRedirects.map((item) => [normalizeRedirectPath(item?.oldUrl), item]),
  );

  const seenOldUrls = new Set();
  const bulkOperations = [];
  const validationErrors = [];
  const warningMessages = [];
  const stagedActiveRedirects = new Map();
  const stagedActiveTargets = new Set();

  for (const row of rows) {
    const normalizedOld = normalizeRedirectPath(row.oldUrl);
    if (seenOldUrls.has(normalizedOld)) {
      validationErrors.push(
        `Row ${row.rowNumber}: Duplicate old_url inside CSV (${normalizedOld}).`,
      );
      continue;
    }
    seenOldUrls.add(normalizedOld);

    const existing = existingByOldUrl.get(normalizedOld);
    const validation = await validateRedirectInput(row, {
      excludeId: existing?._id?.toString?.() || "",
    });

    if (validation.errors.length > 0) {
      validationErrors.push(`Row ${row.rowNumber}: ${validation.errors.join(" ")}`);
      continue;
    }

    if (
      validation.value.status === "active" &&
      validation.value.redirectType !== 410
    ) {
      if (stagedActiveRedirects.has(validation.value.newUrl)) {
        validationErrors.push(
          `Row ${row.rowNumber}: Redirect chain detected inside CSV (new_url already used as old_url).`,
        );
        continue;
      }

      if (stagedActiveTargets.has(validation.value.oldUrl)) {
        validationErrors.push(
          `Row ${row.rowNumber}: Redirect chain detected inside CSV (old_url already used as a redirect target).`,
        );
        continue;
      }

      const reverseTarget = stagedActiveRedirects.get(validation.value.newUrl);
      if (reverseTarget && reverseTarget === validation.value.oldUrl) {
        validationErrors.push(
          `Row ${row.rowNumber}: Redirect loop detected inside CSV.`,
        );
        continue;
      }
    }

    if (validation.warnings.length > 0) {
      warningMessages.push(`Row ${row.rowNumber}: ${validation.warnings.join(" ")}`);
    }

    if (validation.value.status === "active") {
      stagedActiveRedirects.set(validation.value.oldUrl, validation.value.newUrl);
      if (validation.value.redirectType !== 410 && validation.value.newUrl) {
        stagedActiveTargets.add(validation.value.newUrl);
      }
    }

    bulkOperations.push({
      updateOne: {
        filter: { oldUrl: validation.value.oldUrl },
        update: {
          $set: {
            newUrl: validation.value.newUrl,
            redirectType: validation.value.redirectType,
            status: validation.value.status,
          },
          $setOnInsert: {
            oldUrl: validation.value.oldUrl,
            hitsCount: 0,
            createdBy: adminId || null,
          },
        },
        upsert: true,
      },
    });
  }

  if (validationErrors.length > 0) {
    return {
      success: false,
      message: "CSV validation failed.",
      errors: validationErrors,
      warnings: warningMessages,
    };
  }

  if (bulkOperations.length === 0) {
    return {
      success: false,
      message: "No valid rows found in CSV.",
      errors: [],
      warnings: warningMessages,
    };
  }

  const writeResult = await Redirect.bulkWrite(bulkOperations, { ordered: false });
  invalidateRedirectCache();

  return {
    success: true,
    message: "Bulk redirects uploaded successfully.",
    summary: {
      matchedCount: Number(writeResult?.matchedCount) || 0,
      modifiedCount: Number(writeResult?.modifiedCount) || 0,
      upsertedCount: Number(writeResult?.upsertedCount) || 0,
      processedRows: bulkOperations.length,
    },
    warnings: warningMessages,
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
    const query = buildRedirectQuery(searchParams);

    if (normalizeText(searchParams.get("export")).toLowerCase() === "csv") {
      await connectToDatabase();
      const docs = await Redirect.find(query).sort({ createdAt: -1 }).lean();
      const csv = redirectsToCsv(docs);
      const today = new Date().toISOString().slice(0, 10);

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="redirects-${today}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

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

    await connectToDatabase();
    const [docs, totalCount] = await Promise.all([
      Redirect.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Redirect.countDocuments(query),
    ]);

    return NextResponse.json(
      {
        success: true,
        redirects: docs.map(toRedirectPayload),
        totalCount,
        totalPages: totalCount === 0 ? 0 : Math.ceil(totalCount / limit),
        currentPage: page,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch redirects." },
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

    if (mode === "bulk_csv_upload") {
      const parseResult = parseCsvRows(body?.csvContent);
      if (parseResult.error) {
        return NextResponse.json(
          { success: false, message: parseResult.error },
          { status: 400 },
        );
      }

      const uploadResult = await handleBulkUpload(parseResult.rows, auth.admin.id);
      if (!uploadResult.success) {
        return NextResponse.json(uploadResult, { status: 400 });
      }

      return NextResponse.json(uploadResult, { status: 200 });
    }

    const validation = await validateRedirectInput(body);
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

    invalidateRedirectCache();

    return NextResponse.json(
      {
        success: true,
        message: "Redirect created successfully.",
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
      { success: false, message: "Failed to create redirect." },
      { status: 500 },
    );
  }
}
