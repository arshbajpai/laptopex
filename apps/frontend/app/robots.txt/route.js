import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import { getSiteBaseUrl } from "@/utils/siteBaseUrl";

export const dynamic = "force-dynamic";

function buildDefaultRobotsContent(baseUrl) {
  const lines = ["User-agent: *", "Allow: /"];

  if (baseUrl) {
    lines.push(`Sitemap: ${baseUrl}/sitemap_index.xml`);
  }

  return `${lines.join("\n")}\n`;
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
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  } catch {
    return new Response(
      buildDefaultRobotsContent(getSiteBaseUrl()),
      {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
        },
      },
    );
  }
}
