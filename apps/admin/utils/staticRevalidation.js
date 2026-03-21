import { revalidatePath, revalidateTag } from "next/cache";
import { getSiteUrl } from "@/utils/seo";

function normalizePath(pathname) {
  const value = String(pathname || "").trim();
  if (!value) {
    return "";
  }

  return value.startsWith("/") ? value : `/${value}`;
}

function resolveOrigin(request) {
  const requestOrigin = request?.nextUrl?.origin;
  if (requestOrigin) {
    return requestOrigin;
  }

  return getSiteUrl();
}

export async function revalidateAndWarmStaticPaths(request, { paths = [], tags = [], warm = true } = {}) {
  const uniqueTags = Array.from(new Set((Array.isArray(tags) ? tags : []).filter(Boolean)));
  const uniquePaths = Array.from(
    new Set((Array.isArray(paths) ? paths : []).map((item) => normalizePath(item)).filter(Boolean)),
  );

  uniqueTags.forEach((tag) => {
    revalidateTag(tag);
  });

  uniquePaths.forEach((pathname) => {
    revalidatePath(pathname, "page");
  });

  if (!warm || uniquePaths.length === 0) {
    return uniquePaths.map((pathname) => ({
      path: pathname,
      warmed: false,
      ok: true,
      status: 0,
    }));
  }

  const origin = resolveOrigin(request);
  const warmResults = await Promise.all(
    uniquePaths.map(async (pathname) => {
      try {
        const response = await fetch(new URL(pathname, origin).toString(), {
          method: "GET",
          cache: "no-store",
          headers: {
            "x-laptopex-static-warm": "1",
          },
        });

        return {
          path: pathname,
          warmed: true,
          ok: response.ok,
          status: response.status,
        };
      } catch {
        return {
          path: pathname,
          warmed: true,
          ok: false,
          status: 0,
        };
      }
    }),
  );

  return warmResults;
}
