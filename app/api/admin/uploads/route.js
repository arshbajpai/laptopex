import { NextResponse } from "next/server";
import { extname } from "path";
import connectToDatabase from "@/lib/mongodb";
import MediaAsset from "@/models/MediaAsset";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { deleteFromS3, uploadBufferToS3 } from "@/utils/s3Storage";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function deriveAltFromFileName(fileName = "") {
  const cleaned = String(fileName || "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned;
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const folder = formData.get("folder") || "images";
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

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadBufferToS3({
      buffer,
      contentType: file.type || "application/octet-stream",
      fileName: file.name || "upload.bin",
      folder: typeof folder === "string" ? folder : "images",
    });

    await connectToDatabase();

    const extension = extname(file.name || "").toLowerCase().replace(/^\./, "");
    const alt =
      typeof rawAlt === "string" && rawAlt.trim()
        ? rawAlt.trim()
        : deriveAltFromFileName(file.name || "upload");
    const media = await MediaAsset.findOneAndUpdate(
      { key: uploaded.key },
      {
        $set: {
          key: uploaded.key,
          url: uploaded.url,
          fileName: file.name || "upload.bin",
          fileExtension: extension,
          contentType: file.type || "application/octet-stream",
          sizeBytes: Number(file.size) || 0,
          width: Number.isFinite(width) && width > 0 ? width : 0,
          height: Number.isFinite(height) && height > 0 ? height : 0,
          folder: typeof folder === "string" ? folder.trim() || "images" : "images",
          alt,
          uploadedBy: auth.admin?.id || "",
        },
      },
      {
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
      },
    ).lean();

    return NextResponse.json({
      success: true,
      file: uploaded,
      media,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to upload file." },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const key = typeof body?.key === "string" ? body.key.trim() : "";

    if (!key) {
      return NextResponse.json(
        { success: false, message: "key is required." },
        { status: 400 },
      );
    }

    await deleteFromS3(key);
    await connectToDatabase();
    await MediaAsset.deleteOne({ key });

    return NextResponse.json({
      success: true,
      message: "File deleted successfully.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to delete file." },
      { status: 500 },
    );
  }
}
