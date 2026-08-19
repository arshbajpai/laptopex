import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import CustomerFeed from "@/models/CustomerFeed";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isAdminRole } from "@/config/user-access";
import { normalizeText } from "@/utils/customerFeeds";

const EXTENSION_BY_CONTENT_TYPE = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/avif": "avif",
};

/**
 * Images live on S3 (and a few legacy rows still point at an external CDN), so
 * the browser's `download` attribute is ignored for them — it only honours
 * same-origin URLs. This route re-serves the stored image from our own origin
 * with an `attachment` disposition so the download actually happens, and with a
 * filename the admin can recognise instead of the opaque `1699…-a1b2c3.webp`
 * key S3 stores it under.
 */

function slugify(value) {
  return normalizeText(value, { maxLength: 60 })
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildFileName(doc, extension) {
  const parts = [doc?.customerName, doc?.city, doc?.laptopModel].map(slugify).filter(Boolean);
  const base = parts.join("-") || `happy-customer-${doc?._id?.toString?.() || "image"}`;
  return `${base}.${extension}`;
}

function resolveExtension(contentType, sourceUrl) {
  if (EXTENSION_BY_CONTENT_TYPE[contentType]) {
    return EXTENSION_BY_CONTENT_TYPE[contentType];
  }
  const fromUrl = sourceUrl.split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1];
  return fromUrl ? fromUrl.toLowerCase() : "webp";
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!isAdminRole(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to download happy customer images." },
      { status: 403 },
    );
  }

  const id = normalizeText(params?.id, { maxLength: 48 });
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid customer feed id." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const item = await CustomerFeed.findById(id)
      .select("imagePath thumbnailPath customerName city laptopModel")
      .lean();

    if (!item) {
      return NextResponse.json(
        { success: false, message: "Customer feed not found." },
        { status: 404 },
      );
    }

    // Always the full image — downloading the 560px thumbnail would defeat the
    // point. Thumbnail is only the fallback for rows that never got a main file.
    const sourceUrl =
      normalizeText(item.imagePath, { maxLength: 1200 }) ||
      normalizeText(item.thumbnailPath, { maxLength: 1200 });

    // The URL comes from our own database, never from the request, but keep the
    // scheme check so a malformed row cannot turn into a file:// read.
    if (!/^https?:\/\//i.test(sourceUrl)) {
      return NextResponse.json(
        { success: false, message: "This item has no downloadable image." },
        { status: 404 },
      );
    }

    const upstream = await fetch(sourceUrl, { cache: "no-store" });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { success: false, message: "Failed to fetch the image from storage." },
        { status: 502 },
      );
    }

    const contentType = String(upstream.headers.get("content-type") || "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    const fileName = buildFileName(item, resolveExtension(contentType, sourceUrl));

    const headers = new Headers({
      "Content-Type": contentType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    });

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }

    return new NextResponse(upstream.body, { status: 200, headers });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to download the image." },
      { status: 500 },
    );
  }
}
