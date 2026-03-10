import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import SectionRenderer from "@/components/SectionRenderer";
import FaqSection from "@/components/sections/FaqSection";
import { resolveCanonicalUrl } from "@/utils/seo";
import connectToDatabase from "@/lib/mongodb";
import CityPageModel from "@/models/CityPage";
import { isAdminRequestFromCookieStore, toRenderableCityPage } from "@/utils/cityPageAccess";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { buildCityPageStructuredDataGraph } from "@/utils/cityStructuredData";

export const dynamic = "force-dynamic";

async function getCityPageBySlug(slug) {
  await connectToDatabase();
  const cityPage = await CityPageModel.findOne({ slug, isDeleted: false }).lean();
  if (!cityPage) {
    return null;
  }

  if (cityPage.status !== "public") {
    const isAdmin = isAdminRequestFromCookieStore(cookies());
    if (!isAdmin) {
      return null;
    }
  }

  return toRenderableCityPage(cityPage);
}

export async function generateMetadata({ params }) {
  const cityPage = await getCityPageBySlug(params.slug);

  if (!cityPage) {
    return {
      title: "City Page Not Found | LaptopEx",
    };
  }

  const seo = cityPage.seo || {};

  return {
    title: seo.metaTitle || cityPage.cityName || "LaptopEx",
    description: seo.metaDescription || "",
    alternates: {
      canonical: resolveCanonicalUrl({
        canonical: seo.canonical,
        pathname: `/${cityPage.slug || params.slug}`,
      }),
    },
    robots:
      seo.index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
  };
}

export default async function CityPage({ params }) {
  const cityPage = await getCityPageBySlug(params.slug);

  if (!cityPage) {
    notFound();
  }
  const citySchemaGraph = await buildCityPageStructuredDataGraph(cityPage, {
    slug: params.slug,
  });

  if (cityPage.templateKey) {
    return (
      <>
        {citySchemaGraph ? (
          <script
            id={`laptopex-city-schema-${cityPage.slug || params.slug}`}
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

  return (
    <>
      {citySchemaGraph ? (
        <script
          id={`laptopex-city-schema-${cityPage.slug || params.slug}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(citySchemaGraph) }}
        />
      ) : null}
      <main className="mx-auto max-w-7xl px-4 py-6">
        <SectionRenderer sections={cityPage.sections} />
        <FaqSection faq={cityPage.faq} />
      </main>
    </>
  );
}
