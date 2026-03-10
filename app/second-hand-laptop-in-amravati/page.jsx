import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { getStaticCityPageBySlug } from "@/config/city-pages-static";
import { resolveCanonicalUrl } from "@/utils/seo";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { isAdminRequestFromCookieStore, toRenderableCityPage } from "@/utils/cityPageAccess";
import { buildCityPageStructuredDataGraph } from "@/utils/cityStructuredData";

const CITY_PAGE_SLUG = "second-hand-laptop-in-amravati";

export const dynamic = "force-dynamic";

async function getRouteCityPage() {
  try {
    await connectToDatabase();
    const dbCityPage = await CityPage.findOne({ slug: CITY_PAGE_SLUG, isDeleted: false }).lean();

    if (dbCityPage) {
      if (dbCityPage.status !== "public") {
        const isAdmin = isAdminRequestFromCookieStore(cookies());
        if (!isAdmin) {
          return null;
        }
      }

      return toRenderableCityPage(dbCityPage);
    }
  } catch {
    return getStaticCityPageBySlug(CITY_PAGE_SLUG);
  }

  return getStaticCityPageBySlug(CITY_PAGE_SLUG);
}

export async function generateMetadata() {
  const cityPage = await getRouteCityPage();

  if (!cityPage) {
    return {
      title: "City Page Not Found | LaptopEx",
    };
  }

  const seo = cityPage.seo || {};

  return {
    title: seo.metaTitle || `Second Hand Laptop in ${cityPage.cityName} | LaptopEx`,
    description: seo.metaDescription || "",
    alternates: {
      canonical: resolveCanonicalUrl({
        canonical: seo.canonical,
        pathname: `/${cityPage.slug}`,
      }),
    },
    robots:
      seo.index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
  };
}

export default async function AmravatiCityPage() {
  const cityPage = await getRouteCityPage();

  if (!cityPage) {
    notFound();
  }
  const citySchemaGraph = await buildCityPageStructuredDataGraph(cityPage, {
    slug: cityPage.slug || CITY_PAGE_SLUG,
  });

  return (
    <>
      {citySchemaGraph ? (
        <script
          id={`laptopex-city-schema-${cityPage.slug || CITY_PAGE_SLUG}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(citySchemaGraph) }}
        />
      ) : null}
      <WebsiteHeader />
      <CityTemplateRenderer cityPage={cityPage} />
      <WebsiteFooter />
    </>
  );
}
