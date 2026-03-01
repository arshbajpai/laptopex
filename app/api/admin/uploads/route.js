import { NextResponse } from "next/server";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { deleteFromS3, uploadBufferToS3 } from "@/utils/s3Storage";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export async function POST(request) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const folder = formData.get("folder") || "images";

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

    return NextResponse.json({
      success: true,
      file: uploaded,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to upload file." },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  const auth = authorizeAdminRequest(request);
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
