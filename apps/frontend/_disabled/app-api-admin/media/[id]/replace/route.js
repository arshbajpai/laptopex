import { extname } from "path";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import MediaAsset from "@/models/MediaAsset";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { replaceBufferAtS3Key } from "@/utils/s3Storage";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function deriveAltFromFileName(fileName = "") {
  return String(fileName || "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = String(params?.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Media id is required." },
        { status: 400 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const rawAlt = formData.get("alt");
    const width = Number.parseInt(String(formData.get("width") || "0"), 10);
    const height = Number.parseInt(String(formData.get("height") || "0"), 10);

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json(
        { success: false, message: "file is required." },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, message: "File size must be 10MB or less." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const existingAsset = await MediaAsset.findById(id).lean();
    if (!existingAsset?.key) {
      return NextResponse.json(
        { success: false, message: "Media asset not found." },
        { status: 404 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const replaced = await replaceBufferAtS3Key({
      key: existingAsset.key,
      buffer,
      contentType: file.type || existingAsset.contentType || "application/octet-stream",
    });

    const alt =
      typeof rawAlt === "string" && rawAlt.trim()
        ? rawAlt.trim()
        : String(existingAsset.alt || "").trim() || deriveAltFromFileName(file.name || "image");

    const updatedAsset = await MediaAsset.findByIdAndUpdate(
      id,
      {
        $set: {
          url: replaced.url,
          fileName: file.name || existingAsset.fileName || "image",
          fileExtension: extname(file.name || "").toLowerCase().replace(/^\./, ""),
          contentType: file.type || existingAsset.contentType || "application/octet-stream",
          sizeBytes: Number(file.size) || 0,
          width: Number.isFinite(width) && width > 0 ? width : 0,
          height: Number.isFinite(height) && height > 0 ? height : 0,
          alt,
          uploadedBy: auth.admin?.id || existingAsset.uploadedBy || "",
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after", runValidators: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Image replaced successfully.",
      item: updatedAsset,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to replace image." },
      { status: 500 },
    );
  }
}
