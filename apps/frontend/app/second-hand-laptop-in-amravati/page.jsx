import { notFound } from "next/navigation";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { getStaticCityPageBySlug } from "@/config/city-pages-static";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { toRenderableCityPage } from "@/utils/cityPageAccess";
import { buildCityPageStructuredDataGraph } from "@/utils/cityStructuredData";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

const CITY_PAGE_SLUG = "second-hand-laptop-in-amravati";

export const dynamic = "force-static";

async function getRouteCityPage() {
  try {
    await connectToDatabase();
    const dbCityPage = await CityPage.findOne({ slug: CITY_PAGE_SLUG, isDeleted: false }).lean();

    if (dbCityPage) {
      if (dbCityPage.status !== "public") {
        return null;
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
  const globalDefaults = await getGlobalSeoDefaults();

  if (!cityPage) {
    return {
      title: "City Page Not Found | LaptopEx",
    };
  }

  const seo = cityPage.seo || {};

  return buildMetadataWithGlobalSeo({
    seo,
    pathname: `/${cityPage.slug}`,
    fallbackTitle: `Second Hand Laptop in ${cityPage.cityName} | LaptopEx`,
    globalDefaults,
  });
}

export default async function AmravatiCityPage() {
  const cityPage = await getRouteCityPage();

  if (!cityPage) {
    notFound();
  }
  let citySchemaGraph = null;
  try {
    citySchemaGraph = await buildCityPageStructuredDataGraph(cityPage, {
      slug: cityPage.slug || CITY_PAGE_SLUG,
    });
  } catch {
    citySchemaGraph = null;
  }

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
