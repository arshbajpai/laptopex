import { cookies } from "next/headers";
import StaticHomeContent from "@/components/public/home/StaticHomeContent";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { resolveCanonicalUrl } from "@/utils/seo";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { isAdminRequestFromCookieStore } from "@/utils/cityPageAccess";
import { resolveHomePageDataFromSettings } from "@/config/home-page-defaults";

export const dynamic = "force-dynamic";

async function getHomePageForRender() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({}).sort({ updatedAt: -1 }).lean();
    const isAdmin = isAdminRequestFromCookieStore(cookies());
    const resolved = resolveHomePageDataFromSettings(settings, { isAdmin });
    return {
      ...resolved,
      isAdmin,
    };
  } catch {
    const resolved = resolveHomePageDataFromSettings(null, { isAdmin: false });
    return {
      ...resolved,
      isAdmin: false,
    };
  }
}

export async function generateMetadata() {
  const resolved = await getHomePageForRender();
  const seo = resolved?.page?.seo || {};

  return {
    title: seo.metaTitle || "Second Hand Laptop, Buy Refurbished Laptops, 3 Year Warranty",
    description:
      seo.metaDescription ||
      "Second Hand Laptop, Refurbished Laptops, Used Laptops, Old Laptops starting from 15000 with 3 Year Warranty.",
    alternates: {
      canonical: resolveCanonicalUrl({
        canonical: seo.canonical,
        pathname: "/",
      }),
    },
    robots: seo.index === false ? { index: false, follow: false } : { index: true, follow: true },
  };
}

export default async function HomePage() {
  const resolved = await getHomePageForRender();
  const inlineEdit =
    resolved?.isAdmin
      ? {
          enabled: true,
          resourceType: "home-page",
          resourceId: "home",
          scope: "content",
        }
      : null;

  return (
    <>
      <WebsiteHeader />
      <StaticHomeContent homePage={resolved?.page} inlineEdit={inlineEdit} />
      <WebsiteFooter />
    </>
  );
}
