import { notFound } from "next/navigation";
import { cache } from "react";
import SectionRenderer from "@/components/SectionRenderer";
import FaqSection from "@/components/sections/FaqSection";
import connectToDatabase from "@/lib/mongodb";
import { assertStaticParams, connectForStaticParams } from "@/utils/staticParamsGuard";
import CityPageModel from "@/models/CityPage";
import { toRenderableCityPage } from "@/utils/cityPageAccess";
import PublicAdminEditLink from "@/components/public/admin/PublicAdminEditLink";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { buildCityPageStructuredDataGraph } from "@/utils/cityStructuredData";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

// DELIBERATELY force-static, with no `revalidate`.
//
// These 112 /city/<slug>/ URLs are duplicates of /<slug>/ and self-canonicalise
// to them, so they are crawl waste rather than pages we optimise (logged as
// out-of-scope in the Gurgaon brief, part 15.4).
//
// Consequence worth knowing: the Google rating pill on the three city pages that
// have one refreshes on DEPLOY ONLY here. The canonical /<slug>/ route runs ISR
// at 6h and picks up the daily sync; this mirror does not. That is an accepted
// trade — switching 112 pages to ISR to freshen a number on 3 duplicates that
// point elsewhere is not worth the caching change. Do not assume the rating is
// live on this route.
export const dynamic = "force-static";

const getCityPageBySlug = cache(async (slug) => {
  await connectToDatabase();
  const cityPage = await CityPageModel.findOne({ slug, isDeleted: false }).lean();
  if (!cityPage) {
    return null;
  }

  if (cityPage.status !== "public") {
    return null;
  }

  return toRenderableCityPage(cityPage);
});

export async function generateStaticParams() {
  const connected = await connectForStaticParams("city/[slug]");
  if (!connected) {
    return [];
  }

  try {
    const cityPages = await CityPageModel.find({
      isDeleted: false,
      status: "public",
    })
      .select("slug")
      .lean();

    const params = (Array.isArray(cityPages) ? cityPages : [])
      .map((item) => ({ slug: String(item?.slug || "").trim() }))
      .filter((item) => item.slug);

    return assertStaticParams("city/[slug]", params, { minimum: 1 });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Build aborted")) {
      throw error;
    }
    throw new Error(
      `Build aborted while generating static params for "city/[slug]": ${
        error?.message || "unknown error"
      }`,
    );
  }
}

export async function generateMetadata({ params }) {
  const cityPage = await getCityPageBySlug(params.slug);
  const globalDefaults = await getGlobalSeoDefaults();

  if (!cityPage) {
    return {
      title: "City Page Not Found | LaptopEx",
    };
  }

  const seo = cityPage.seo || {};

  return buildMetadataWithGlobalSeo({
    seo,
    pathname: `/${cityPage.slug || params.slug}`,
    fallbackTitle: cityPage.cityName || "LaptopEx",
    globalDefaults,
  });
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
        <PublicAdminEditLink
          href={cityPage?.id ? `/admin/city-pages/${cityPage.id}` : ""}
          label="Edit City Page"
        />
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
