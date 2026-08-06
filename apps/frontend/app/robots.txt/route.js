import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

export const dynamic = "force-dynamic";

const COMMON_DISALLOW_RULES = [
  // Staging previews awaiting sign-off. Never crawlable, never indexable.
  "/test/",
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

// Paths that must never be crawlable, whatever robots.txt an admin has saved.
// The served file comes from SeoSettings.robotsContent when one exists, so a rule
// added only to COMMON_DISALLOW_RULES would silently never reach production.
// These are re-injected into every User-agent group on the way out.
const ENFORCED_DISALLOW_RULES = ["/test/"];

// Insert each enforced rule into every group of `content` that is missing it. A
// robots.txt rule only applies to the group it sits in, so a single global block
// appended at the end would be ignored by any bot matching a more specific group.
function enforceDisallowRules(content) {
  const lines = String(content).split(/\r?\n/);
  const output = [];
  let groupRules = [];
  let groupStart = -1;

  const flushGroup = () => {
    if (groupStart === -1) {
      return;
    }
    const missing = ENFORCED_DISALLOW_RULES.filter((rule) => !groupRules.includes(rule));
    // Insert directly after the User-agent line so the rule is unmissable.
    output.splice(groupStart + 1, 0, ...missing.map((rule) => `Disallow: ${rule}`));
    groupStart = -1;
    groupRules = [];
  };

  lines.forEach((line) => {
    if (/^\s*user-agent\s*:/i.test(line)) {
      flushGroup();
      groupStart = output.length;
      output.push(line);
      return;
    }

    const disallow = line.match(/^\s*disallow\s*:\s*(\S*)\s*$/i);
    if (disallow && groupStart !== -1) {
      groupRules.push(disallow[1]);
    }
    output.push(line);
  });

  flushGroup();
  return output.join("\n");
}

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

    return new Response(enforceDisallowRules(content), {
      status: 200,
      headers: ROBOTS_RESPONSE_HEADERS,
    });
  } catch {
    return new Response(
      enforceDisallowRules(buildDefaultRobotsContent(getSiteBaseUrl())),
      {
        status: 200,
        headers: ROBOTS_RESPONSE_HEADERS,
      },
    );
  }
}
