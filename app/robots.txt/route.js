import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";

export const dynamic = "force-dynamic";

function normalizeBaseUrl(url) {
  return typeof url === "string" ? url.trim().replace(/\/+$/, "") : "";
}

function resolveBaseUrl(request) {
  const envBaseUrl = normalizeBaseUrl(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL,
  );
  if (envBaseUrl) {
    return envBaseUrl;
  }

  const requestUrl = typeof request?.url === "string" ? request.url : "";
  if (requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      const origin = normalizeBaseUrl(parsed.origin);
      if (origin && origin !== "null") {
        return origin;
      }
    } catch {
      // Ignore malformed request URLs and continue with header-based fallbacks.
    }
  }

  const forwardedHost =
    request?.headers?.get("x-forwarded-host") || request?.headers?.get("host") || "";
  if (!forwardedHost) {
    return "";
  }

  const forwardedProto =
    request?.headers?.get("x-forwarded-proto") ||
    (forwardedHost.includes("localhost") ? "http" : "https");

  return normalizeBaseUrl(`${forwardedProto}://${forwardedHost}`);
}

function buildDefaultRobotsContent(baseUrl) {
  const lines = ["User-agent: *", "Allow: /"];

  if (baseUrl) {
    lines.push(`Sitemap: ${baseUrl}/sitemap.xml`);
  }

  return `${lines.join("\n")}\n`;
}

export async function GET(request) {
  try {
    await connectToDatabase();

    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();
    const storedRobots = typeof settings?.robotsContent === "string" ? settings.robotsContent : "";
    const content =
      storedRobots.trim().length > 0
        ? storedRobots
        : buildDefaultRobotsContent(resolveBaseUrl(request));

    return new Response(content, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  } catch {
    return new Response(
      buildDefaultRobotsContent(resolveBaseUrl(request)),
      {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
        },
      },
    );
  }
}
