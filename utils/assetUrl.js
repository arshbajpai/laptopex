const DEFAULT_PUBLIC_S3_BASE = "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex";
const IMAGE_EXTENSION_PATTERN = /\.(avif|webp|png|jpe?g|gif|svg|bmp|ico|tiff?)(?:$|[?#])/i;
const ABSOLUTE_URL_PATTERN = /^https?:\/\//i;
const ABSOLUTE_LEGACY_UPLOAD_PATTERN =
  /https?:\/\/(?:www\.)?(?:laptopex\.com|localhost(?::\d+)?)(?:\/laptopex)?\/wp-content\/uploads\/[^\s"'<>)]*/gi;
const RELATIVE_UPLOAD_PATTERN_WITH_PREFIX = /(^|[\s"'(=])\/wp-content\/uploads\/[^\s"'<>)]*/gi;
const DUPLICATED_S3_UPLOAD_PATTERN =
  /(https?:\/\/[^\s"'<>)]*\/laptopex)https?:\/\/[^\s"'<>)]*\/laptopex\/wp-content\/uploads\/([^\s"'<>)]*)/gi;

function sanitizePathSegment(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function trimTrailingSlashes(value) {
  return String(value || "").replace(/\/+$/, "");
}

function encodePathSegments(value) {
  return String(value || "")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function getPublicS3BaseUrl() {
  const explicit =
    process.env.NEXT_PUBLIC_S3_PUBLIC_BASE_URL ||
    process.env.S3_PUBLIC_BASE_URL;
  if (explicit) {
    return trimTrailingSlashes(explicit);
  }

  const endpoint =
    process.env.NEXT_PUBLIC_S3_ENDPOINT ||
    process.env.S3_ENDPOINT ||
    "";
  const bucket =
    process.env.NEXT_PUBLIC_S3_BUCKET ||
    process.env.S3_BUCKET ||
    "";
  const basePath =
    process.env.NEXT_PUBLIC_S3_BASE_PATH ||
    process.env.S3_BASE_PATH ||
    "";

  if (endpoint && bucket) {
    const normalizedBasePath = sanitizePathSegment(basePath);
    const prefix = normalizedBasePath ? `${normalizedBasePath}/laptopex` : "laptopex";
    return `${trimTrailingSlashes(endpoint)}/${sanitizePathSegment(bucket)}/${prefix}`;
  }

  return DEFAULT_PUBLIC_S3_BASE;
}

export function isImageLikeUrl(value = "") {
  return IMAGE_EXTENSION_PATTERN.test(String(value || ""));
}

export function extractWpUploadsRelativePath(input = "") {
  const raw = String(input || "").trim();
  if (!raw) {
    return "";
  }

  let pathname = raw;
  if (ABSOLUTE_URL_PATTERN.test(raw) || raw.startsWith("//")) {
    try {
      const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
      pathname = url.pathname || "";
    } catch {
      return "";
    }
  } else if (raw.startsWith("/")) {
    pathname = raw;
  } else {
    return "";
  }

  const normalizedPathname = pathname.replace(/\\/g, "/");
  const marker = "/wp-content/uploads/";
  const markerIndex = normalizedPathname.toLowerCase().indexOf(marker);
  if (markerIndex === -1) {
    return "";
  }

  const relativePath = normalizedPathname
    .slice(markerIndex + marker.length)
    .replace(/^\/+/, "");
  if (!relativePath) {
    return "";
  }

  let decodedRelativePath = relativePath;
  try {
    decodedRelativePath = decodeURIComponent(relativePath);
  } catch {
    decodedRelativePath = relativePath;
  }
  return isImageLikeUrl(decodedRelativePath) ? decodedRelativePath : "";
}

export function toS3UploadsUrl(relativePath = "") {
  const cleaned = sanitizePathSegment(relativePath);
  if (!cleaned) {
    return "";
  }
  return `${getPublicS3BaseUrl()}/wp-content/uploads/${encodePathSegments(cleaned)}`;
}

export function resolveImageAssetUrl(input = "") {
  const raw = String(input || "").trim();
  if (!raw) {
    return "";
  }

  const relativePath = extractWpUploadsRelativePath(raw);
  if (relativePath) {
    return toS3UploadsUrl(relativePath);
  }

  return raw;
}

export function replaceLegacyImageUrlsInText(input = "") {
  if (typeof input !== "string" || !input) {
    return "";
  }

  const publicBase = getPublicS3BaseUrl();
  let output = input.replace(DUPLICATED_S3_UPLOAD_PATTERN, (_, __, relativePathSuffix) => {
    const relativePath = extractWpUploadsRelativePath(`/wp-content/uploads/${relativePathSuffix}`);
    return relativePath ? toS3UploadsUrl(relativePath) : `${publicBase}/wp-content/uploads/${relativePathSuffix}`;
  });

  output = output.replace(
    ABSOLUTE_LEGACY_UPLOAD_PATTERN,
    (match) => {
      const nextValue = resolveImageAssetUrl(match);
      return nextValue || match;
    },
  );

  output = output.replace(
    RELATIVE_UPLOAD_PATTERN_WITH_PREFIX,
    (match, prefix = "") => {
      const pathWithMarker = match.slice(prefix.length);
      const nextValue = resolveImageAssetUrl(pathWithMarker);
      return nextValue ? `${prefix}${nextValue}` : match;
    },
  );

  return output;
}
