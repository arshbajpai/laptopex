const OPTIMIZABLE_IMAGE_HOSTS = new Set([
  "in-maa-1.linodeobjects.com",
  "cdn.laptopex.com",
]);

export function canUseNextImageOptimization(src) {
  const value = typeof src === "string" ? src.trim() : "";
  if (!value) {
    return false;
  }

  if (value.startsWith("/")) {
    return true;
  }

  if (value.startsWith("data:") || value.startsWith("blob:")) {
    return false;
  }

  try {
    const parsedUrl = new URL(value);
    return parsedUrl.protocol === "https:" && OPTIMIZABLE_IMAGE_HOSTS.has(parsedUrl.hostname);
  } catch {
    return false;
  }
}
