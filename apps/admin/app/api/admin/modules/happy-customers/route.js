import { NextResponse } from "next/server";
import sharp from "sharp";
import connectToDatabase from "@/lib/mongodb";
import CustomerFeed from "@/models/CustomerFeed";
import Settings from "@/models/Settings";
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
  CUSTOMER_FEED_CITY_OPTIONS,
} from "@/utils/customerFeeds";
import { DEFAULT_SHARED_MODULE_SETTINGS } from "@/config/shared-modules-defaults";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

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

function toPublicSettingsPayload(settingsDoc) {
  return {
    happyCustomersTitle:
      normalizeText(settingsDoc?.sharedHappyCustomersTitle, { maxLength: 120 }) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersTitle,
    happyCustomersProfileUrl:
      normalizeText(settingsDoc?.sharedHappyCustomersProfileUrl, { maxLength: 600 }) ||
      DEFAULT_SHARED_MODULE_SETTINGS.happyCustomersProfileUrl,
  };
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

function buildSearchQuery(search) {
  const q = normalizeText(search, { maxLength: 80 });
  if (!q) {
    return null;
  }

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "i");
  return {
    $or: [
      { customerName: regex },
      { city: regex },
      { address: regex },
      { laptopModel: regex },
      { caption: regex },
      { altText: regex },
    ],
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    await connectToDatabase();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, normalizeInteger(searchParams.get("page"), 1));
    const limit = Math.min(MAX_LIMIT, Math.max(1, normalizeInteger(searchParams.get("limit"), DEFAULT_LIMIT)));
    const statusFilter = normalizeText(searchParams.get("status"), { maxLength: 20 }).toLowerCase();
    const typeFilter = normalizeText(searchParams.get("customerType"), { maxLength: 20 }).toLowerCase();
    const featuredFilter = normalizeText(searchParams.get("featured"), { maxLength: 10 }).toLowerCase();
    const search = normalizeText(searchParams.get("search"), { maxLength: 80 });

    const query = {};
    if (statusFilter === "active" || statusFilter === "inactive") {
      query.status = statusFilter;
    }
    // Both filters have to treat an ABSENT field as the default value, because
    // every row written before these fields existed has no key at all. The
    // serializer already reports those rows as individual / not-featured, so a
    // strict equality match here would filter away rows the list is showing —
    // "Individual" would have returned nothing at all.
    if (typeFilter === "corporate") {
      query.customerType = "corporate";
    } else if (typeFilter === "individual") {
      query.customerType = { $ne: "corporate" };
    }
    if (featuredFilter === "true") {
      query.isFeatured = true;
    } else if (featuredFilter === "false") {
      query.isFeatured = { $ne: true };
    }
    const searchQuery = buildSearchQuery(search);
    if (searchQuery) {
      Object.assign(query, searchQuery);
    }

    const skip = (page - 1) * limit;

    const [items, total, settingsDoc, storedCities] = await Promise.all([
      CustomerFeed.find(query)
        .sort({ displayOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      CustomerFeed.countDocuments(query),
      Settings.findOne({}).sort({ updatedAt: -1 }).lean(),
      // Distinct over the WHOLE collection, not the current page — the picker
      // must offer every city that exists, not just the twenty rows on screen.
      CustomerFeed.distinct("city"),
    ]);

    // Canonical options first, then anything else the data holds. Normalising
    // before the Set is what collapses "noida"/"Noida" and "New delhi"/"Newdelhi"
    // into one entry each instead of listing all 45 raw spellings.
    const cityOptions = Array.from(
      new Set([
        ...CUSTOMER_FEED_CITY_OPTIONS,
        ...storedCities
          .map((value) => normalizeCustomerCity(value, { maxLength: 120 }))
          .filter(Boolean),
      ]),
    ).sort((a, b) => a.localeCompare(b));

    return NextResponse.json({
      success: true,
      items: items.map(serializeFeedItem),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      cityOptions,
      settings: toPublicSettingsPayload(settingsDoc),
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load happy customer feeds." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  let uploadedMainKey = "";
  let uploadedThumbKey = "";

  try {
    const formData = await request.formData();
    const file = formData.get("image");

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json(
        { success: false, message: "Image is required." },
        { status: 400 },
      );
    }

    const instagramUrlValue = normalizeInstagramUrl(formData.get("instagramUrl"));
    if (instagramUrlValue === null) {
      return NextResponse.json(
        { success: false, message: "Instagram URL format is invalid." },
        { status: 400 },
      );
    }

    const customerName = normalizeText(formData.get("customerName"), { maxLength: 120 });
    // A locality typed into the city box is moved to address rather than stored
    // as a city. Harmless now that the UI is a dropdown, but it keeps imports and
    // any direct API caller honest.
    const { city, address } = resolveCityAndAddress(formData.get("city"), formData.get("address"));
    const laptopModel = normalizeText(formData.get("laptopModel"), { maxLength: 160 });
    const caption = normalizeText(formData.get("caption"), { maxLength: 500 });
    const submittedAlt = normalizeText(formData.get("altText"), { maxLength: 280 });
    const displayOrderInput = normalizeInteger(formData.get("displayOrder"), -1);
    const status = normalizeStatus(formData.get("status"), "active");
    const customerType = normalizeCustomerType(formData.get("customerType"), "individual");
    const isFeatured = normalizeBooleanFlag(formData.get("isFeatured"), false);

    const imageResult = await processCustomerFeedImage(file);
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

    await connectToDatabase();

    let displayOrder = displayOrderInput;
    if (displayOrder < 0) {
      const lastItem = await CustomerFeed.findOne({}).sort({ displayOrder: -1 }).select("displayOrder").lean();
      displayOrder = (Number(lastItem?.displayOrder) || 0) + 1;
    }

    const altText =
      submittedAlt ||
      buildCustomerFeedAltText({
        customerName,
        city,
        laptopModel,
        fallbackCaption: caption,
      });

    const created = await CustomerFeed.create({
      imagePath: mainUpload.url,
      imageKey: mainUpload.key,
      thumbnailPath: thumbUpload.url,
      thumbnailKey: thumbUpload.key,
      imageWidth: imageResult.width,
      imageHeight: imageResult.height,
      thumbnailWidth: imageResult.thumbWidth,
      thumbnailHeight: imageResult.thumbHeight,
      instagramUrl: instagramUrlValue || "",
      customerName,
      city,
      address,
      laptopModel,
      caption,
      altText,
      displayOrder,
      customerType,
      isFeatured,
      status,
      createdBy: auth.admin.id || null,
      updatedBy: auth.admin.id || null,
    });

    return NextResponse.json({
      success: true,
      message: "Customer feed added successfully.",
      item: serializeFeedItem(created.toObject()),
    });
  } catch {
    if (uploadedMainKey) {
      await deleteFromS3(uploadedMainKey).catch(() => {});
    }
    if (uploadedThumbKey) {
      await deleteFromS3(uploadedThumbKey).catch(() => {});
    }
    return NextResponse.json(
      { success: false, message: "Failed to create customer feed." },
      { status: 500 },
    );
  }
}
