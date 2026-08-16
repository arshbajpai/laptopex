import { NextResponse } from "next/server";
import mongoose from "mongoose";
import sharp from "sharp";
import connectToDatabase from "@/lib/mongodb";
import CustomerFeed from "@/models/CustomerFeed";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isAdminRole } from "@/config/user-access";
import { deleteFromS3, uploadBufferToS3 } from "@/utils/s3Storage";
import {
  buildCustomerFeedAltText,
  CUSTOMER_FEED_ALLOWED_TYPES,
  CUSTOMER_FEED_MAX_FILE_BYTES,
  normalizeInstagramUrl,
  normalizeCustomerCity,
  normalizeInteger,
  normalizeStatus,
  normalizeText,
  resolveCityAndAddress,
  normalizeBooleanFlag,
  normalizeCustomerType,
} from "@/utils/customerFeeds";

function ensurePermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!isAdminRole(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to manage happy customer feeds." },
      { status: 403 },
    );
  }

  return null;
}

function serializeFeedItem(doc) {
  return {
    id: doc?._id?.toString?.() || "",
    imagePath: normalizeText(doc?.imagePath, { maxLength: 1200 }),
    thumbnailPath: normalizeText(doc?.thumbnailPath, { maxLength: 1200 }),
    instagramUrl: normalizeText(doc?.instagramUrl, { maxLength: 600 }),
    customerName: normalizeText(doc?.customerName, { maxLength: 120 }),
    city: normalizeCustomerCity(doc?.city, { maxLength: 120 }),
    address: normalizeText(doc?.address, { maxLength: 200 }),
    laptopModel: normalizeText(doc?.laptopModel, { maxLength: 160 }),
    caption: normalizeText(doc?.caption, { maxLength: 500 }),
    altText: normalizeText(doc?.altText, { maxLength: 280 }),
    displayOrder: Number(doc?.displayOrder) || 0,
    customerType: normalizeCustomerType(doc?.customerType),
    isFeatured: Boolean(doc?.isFeatured),
    status: normalizeStatus(doc?.status),
    imageWidth: Number(doc?.imageWidth) || 0,
    imageHeight: Number(doc?.imageHeight) || 0,
    thumbnailWidth: Number(doc?.thumbnailWidth) || 0,
    thumbnailHeight: Number(doc?.thumbnailHeight) || 0,
    createdAt: doc?.createdAt ? new Date(doc.createdAt).toISOString() : "",
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

function optimizeImageToWebP(sourceSharp, { width, height, fit = "inside" }) {
  const qualityLevels = [80, 74, 68, 62];
  let smallestBuffer = null;

  return qualityLevels.reduce(async (previousPromise, quality) => {
    await previousPromise;
    const pipeline = sourceSharp
      .clone()
      .rotate()
      .resize({
        width,
        height,
        fit,
        withoutEnlargement: true,
      })
      .webp({
        quality,
        effort: 5,
      });
    const candidate = await pipeline.toBuffer();
    if (!smallestBuffer || candidate.length < smallestBuffer.length) {
      smallestBuffer = candidate;
    }
    if (candidate.length <= 200 * 1024) {
      throw { done: true, buffer: candidate };
    }
  }, Promise.resolve())
    .then(() => smallestBuffer)
    .catch((error) => {
      if (error?.done && error?.buffer) {
        return error.buffer;
      }
      throw error;
    });
}

async function processCustomerFeedImage(file) {
  const contentType = String(file?.type || "").toLowerCase();
  if (!CUSTOMER_FEED_ALLOWED_TYPES.has(contentType)) {
    return { error: "Only JPG, PNG, and WEBP images are allowed." };
  }

  const sizeBytes = Number(file?.size) || 0;
  if (sizeBytes <= 0 || sizeBytes > CUSTOMER_FEED_MAX_FILE_BYTES) {
    return { error: "Image must be less than or equal to 2MB." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const source = sharp(buffer, { failOnError: true });

  const mainBuffer = await optimizeImageToWebP(source, { width: 1600, height: 1600, fit: "inside" });
  const thumbBuffer = await optimizeImageToWebP(source, { width: 560, height: 560, fit: "cover" });

  const [mainMeta, thumbMeta] = await Promise.all([
    sharp(mainBuffer).metadata(),
    sharp(thumbBuffer).metadata(),
  ]);

  return {
    mainBuffer,
    thumbBuffer,
    width: Number(mainMeta?.width) || 0,
    height: Number(mainMeta?.height) || 0,
    thumbWidth: Number(thumbMeta?.width) || 0,
    thumbHeight: Number(thumbMeta?.height) || 0,
  };
}

function parsePayloadFromFormData(formData) {
  const parseText = (key) => normalizeText(formData.get(key));

  const instagramUrlValue = normalizeInstagramUrl(parseText("instagramUrl"));
  if (instagramUrlValue === null) {
    return { error: "Instagram URL format is invalid." };
  }

  return {
    value: {
      customerName: normalizeText(formData.get("customerName"), { maxLength: 120 }),
      ...resolveCityAndAddress(formData.get("city"), formData.get("address")),
      laptopModel: normalizeText(formData.get("laptopModel"), { maxLength: 160 }),
      caption: normalizeText(formData.get("caption"), { maxLength: 500 }),
      altText: normalizeText(formData.get("altText"), { maxLength: 280 }),
      displayOrder: normalizeInteger(formData.get("displayOrder"), -1),
      status: normalizeStatus(formData.get("status"), "active"),
      customerType: normalizeCustomerType(formData.get("customerType"), "individual"),
      isFeatured: normalizeBooleanFlag(formData.get("isFeatured"), false),
      instagramUrl: instagramUrlValue || "",
      imageFile: formData.get("image"),
    },
  };
}

function parsePayloadFromJson(body) {
  const instagramUrlValue = normalizeInstagramUrl(body?.instagramUrl);
  if (instagramUrlValue === null) {
    return { error: "Instagram URL format is invalid." };
  }

  return {
    value: {
      customerName: normalizeText(body?.customerName, { maxLength: 120 }),
      ...resolveCityAndAddress(body?.city, body?.address),
      laptopModel: normalizeText(body?.laptopModel, { maxLength: 160 }),
      caption: normalizeText(body?.caption, { maxLength: 500 }),
      altText: normalizeText(body?.altText, { maxLength: 280 }),
      displayOrder: normalizeInteger(body?.displayOrder, -1),
      status: normalizeStatus(body?.status, "active"),
      customerType: normalizeCustomerType(body?.customerType, "individual"),
      isFeatured: normalizeBooleanFlag(body?.isFeatured, false),
      instagramUrl: instagramUrlValue || "",
      imageFile: null,
    },
  };
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  const id = normalizeText(params?.id, { maxLength: 48 });
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid customer feed id." },
      { status: 400 },
    );
  }

  let uploadedMainKey = "";
  let uploadedThumbKey = "";

  try {
    let parsedPayload;
    const contentType = String(request.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      parsedPayload = parsePayloadFromFormData(formData);
    } else {
      const body = await request.json().catch(() => ({}));
      parsedPayload = parsePayloadFromJson(body);
    }

    if (parsedPayload.error) {
      return NextResponse.json(
        { success: false, message: parsedPayload.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const existing = await CustomerFeed.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Customer feed not found." },
        { status: 404 },
      );
    }

    const nextPayload = parsedPayload.value;
    const update = {
      customerName: nextPayload.customerName,
      city: nextPayload.city,
      address: nextPayload.address,
      laptopModel: nextPayload.laptopModel,
      caption: nextPayload.caption,
      instagramUrl: nextPayload.instagramUrl,
      customerType: nextPayload.customerType,
      isFeatured: nextPayload.isFeatured,
      status: nextPayload.status,
      updatedBy: auth.admin.id || null,
    };

    if (nextPayload.displayOrder >= 0) {
      update.displayOrder = nextPayload.displayOrder;
    }

    const shouldReplaceImage =
      nextPayload.imageFile && typeof nextPayload.imageFile.arrayBuffer === "function";
    if (shouldReplaceImage) {
      const imageResult = await processCustomerFeedImage(nextPayload.imageFile);
      if (imageResult?.error) {
        return NextResponse.json(
          { success: false, message: imageResult.error },
          { status: 400 },
        );
      }

      const [mainUpload, thumbUpload] = await Promise.all([
        uploadBufferToS3({
          buffer: imageResult.mainBuffer,
          contentType: "image/webp",
          fileName: "customer-feed.webp",
          folder: "uploads/customers",
        }),
        uploadBufferToS3({
          buffer: imageResult.thumbBuffer,
          contentType: "image/webp",
          fileName: "customer-feed-thumb.webp",
          folder: "uploads/customers/thumbs",
        }),
      ]);

      uploadedMainKey = mainUpload.key;
      uploadedThumbKey = thumbUpload.key;

      update.imagePath = mainUpload.url;
      update.imageKey = mainUpload.key;
      update.thumbnailPath = thumbUpload.url;
      update.thumbnailKey = thumbUpload.key;
      update.imageWidth = imageResult.width;
      update.imageHeight = imageResult.height;
      update.thumbnailWidth = imageResult.thumbWidth;
      update.thumbnailHeight = imageResult.thumbHeight;
    }

    update.altText =
      nextPayload.altText ||
      buildCustomerFeedAltText({
        customerName: update.customerName,
        city: update.city,
        laptopModel: update.laptopModel,
        fallbackCaption: update.caption,
      });

    const updated = await CustomerFeed.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: "after" },
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, message: "Customer feed not found." },
        { status: 404 },
      );
    }

    if (shouldReplaceImage) {
      if (existing?.imageKey) {
        await deleteFromS3(existing.imageKey).catch(() => {});
      }
      if (existing?.thumbnailKey) {
        await deleteFromS3(existing.thumbnailKey).catch(() => {});
      }
    }

    return NextResponse.json({
      success: true,
      message: "Customer feed updated successfully.",
      item: serializeFeedItem(updated),
    });
  } catch {
    if (uploadedMainKey) {
      await deleteFromS3(uploadedMainKey).catch(() => {});
    }
    if (uploadedThumbKey) {
      await deleteFromS3(uploadedThumbKey).catch(() => {});
    }
    return NextResponse.json(
      { success: false, message: "Failed to update customer feed." },
      { status: 500 },
    );
  }
}

/**
 * Partial update of the three fields the list edits in place: status,
 * customerType and isFeatured. Only the keys actually present in the body are
 * written.
 *
 * This exists because the alternative — the list re-sending a whole PUT — makes
 * every inline toggle a full overwrite of the row from whatever the client
 * happened to be holding. Any field the caller forgets is silently blanked, and
 * that has already happened once here: the status toggle wiped `address` until
 * it was added to its payload. PATCH removes the failure mode instead of adding
 * two more fields to remember.
 */
export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  const id = normalizeText(params?.id, { maxLength: 48 });
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ success: false, message: "Invalid customer feed id." }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const update = {};

    if (body?.status !== undefined) {
      update.status = normalizeStatus(body.status, "active");
    }
    if (body?.customerType !== undefined) {
      update.customerType = normalizeCustomerType(body.customerType, "individual");
    }
    if (body?.isFeatured !== undefined) {
      update.isFeatured = normalizeBooleanFlag(body.isFeatured, false);
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json(
        { success: false, message: "Nothing to update. Send status, customerType or isFeatured." },
        { status: 400 },
      );
    }

    update.updatedBy = auth.admin.id || null;

    await connectToDatabase();
    const updated = await CustomerFeed.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: "after" },
    ).lean();

    if (!updated) {
      return NextResponse.json({ success: false, message: "Customer feed not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "Customer feed updated successfully.",
      item: serializeFeedItem(updated),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to update customer feed." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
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
    const doc = await CustomerFeed.findByIdAndDelete(id).lean();

    if (!doc) {
      return NextResponse.json(
        { success: false, message: "Customer feed not found." },
        { status: 404 },
      );
    }

    if (doc.imageKey) {
      await deleteFromS3(doc.imageKey).catch(() => {});
    }
    if (doc.thumbnailKey) {
      await deleteFromS3(doc.thumbnailKey).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: "Customer feed deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete customer feed." },
      { status: 500 },
    );
  }
}
