import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

export const dynamic = "force-dynamic";

const COMMON_DISALLOW_RULES = [
  "/category/",
  "/categories/",
  "/tag/",
  "/tags/",
  "/*?s=",
  "/*?search=",
  "/*?q=",
  "/*?query=",
  "/*?filter=",
  "/*?filters=",
  "/*?sort=",
  "/*?orderby=",
  "/*?order=",
  "/*?price=",
  "/*?min_price=",
  "/*?max_price=",
  "/*?page=",
  "/*?paged=",
  "/*?pagenum=",
  "/*?offset=",
  "/*?limit=",
  "/*?session=",
  "/*?sid=",
  "/*?phpsessid=",
  "/*?fbclid=",
  "/*?gclid=",
  "/*?yclid=",
  "/*?msclkid=",
  "/*?preview=",
  "/*?draft=",
  "/*?version=",
  "/*?amp=",
  "/api/",
  "/_next/webpack/",
  "/_next/static/webpack/",
  "/*?*",
];

const COMMON_ASSET_ALLOW_RULES = [
  "/_next/static/",
  "/_next/image/",
  "/assets/",
  "/images/",
  "/fonts/",
];

const ROBOTS_RESPONSE_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "no-cache, max-age=0, must-revalidate",
};

function buildRobotsGroup(userAgent, { crawlDelay = "", extraAllows = [] } = {}) {
  const lines = [`User-agent: ${userAgent}`, "Allow: /"];
  COMMON_DISALLOW_RULES.forEach((rule) => lines.push(`Disallow: ${rule}`));
  COMMON_ASSET_ALLOW_RULES.forEach((rule) => lines.push(`Allow: ${rule}`));
  extraAllows.forEach((rule) => lines.push(`Allow: ${rule}`));
  if (crawlDelay) {
    lines.push(`Crawl-delay: ${crawlDelay}`);
  }
  return lines.join("\n");
}

function buildDefaultRobotsContent(baseUrl) {
  const groups = [
    buildRobotsGroup("*"),
    buildRobotsGroup("Googlebot", {
      crawlDelay: "10",
      extraAllows: ["/*.js$", "/*.css$"],
    }),
    buildRobotsGroup("Googlebot-Image", {
      extraAllows: ["/images/", "/_next/image/"],
    }),
    buildRobotsGroup("Googlebot-Video"),
    buildRobotsGroup("Bingbot", {
      crawlDelay: "10",
      extraAllows: ["/*.js$", "/*.css$"],
    }),
    buildRobotsGroup("DuckDuckBot"),
    buildRobotsGroup("YandexBot"),
  ];

  if (baseUrl) {
    groups.push(`Sitemap: ${baseUrl}/sitemap_index.xml`);
  }

  return `${groups.join("\n\n")}\n`;
}

export async function GET() {
  try {
    await connectToDatabase();

    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();
    const storedRobots = typeof settings?.robotsContent === "string" ? settings.robotsContent : "";
    const content =
      storedRobots.trim().length > 0
        ? storedRobots
        : buildDefaultRobotsContent(getSiteBaseUrl());

    return new Response(content, {
      status: 200,
      headers: ROBOTS_RESPONSE_HEADERS,
    });
  } catch {
    return new Response(
      buildDefaultRobotsContent(getSiteBaseUrl()),
      {
        status: 200,
        headers: ROBOTS_RESPONSE_HEADERS,
      },
    );
  }
}
