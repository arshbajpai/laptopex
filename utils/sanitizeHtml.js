import { replaceLegacyImageUrlsInText } from "@/utils/assetUrl";

export default function sanitizeHtml(input = "") {
  if (typeof input !== "string") {
    return "";
  }

  const cleaned = input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<(iframe|object|embed|link|meta)[^>]*>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "")
    .replace(/javascript:/gi, "");

  return replaceLegacyImageUrlsInText(cleaned);
}
