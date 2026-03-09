import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import SectionRenderer from "@/components/SectionRenderer";
import FaqSection from "@/components/sections/FaqSection";
import CategoryPage from "@/components/public/CategoryPage";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { fetchFromApi } from "@/utils/serverApi";
import { resolveCanonicalUrl } from "@/utils/seo";
import connectToDatabase from "@/lib/mongodb";
import CityPage from "@/models/CityPage";
import { isAdminRequestFromCookieStore, toRenderableCityPage } from "@/utils/cityPageAccess";

export const dynamic = "force-dynamic";

async function getCategoryBySlug(slug) {
  const response = await fetchFromApi(`/api/categories?slug=${encodeURIComponent(slug)}`);
  if (!response?.success || !response?.category) {
    return null;
  }

  return {
    type: "category",
    data: response.category,
  };
}

async function getCityPageBySlug(slug) {
  await connectToDatabase();
  const cityPage = await CityPage.findOne({ slug, isDeleted: false }).lean();
  if (!cityPage) {
    return null;
  }

  if (cityPage.status !== "public") {
    const isAdmin = isAdminRequestFromCookieStore(cookies());
    if (!isAdmin) {
      return null;
    }
  }

  return {
    type: "city-page",
    data: toRenderableCityPage(cityPage),
  };
}

async function getCmsPageBySlug(slug) {
  const response = await fetchFromApi(`/api/pages/${encodeURIComponent(slug)}`);
  if (!response?.success || !response?.page) {
    return null;
  }

  return {
    type: "cms-page",
    data: response.page,
  };
}

async function resolveSlug(slug) {
  const isCityLikeSlug = String(slug || "").startsWith("second-hand-laptop-in-");

  if (isCityLikeSlug) {
    const cityPageFirst = await getCityPageBySlug(slug);
    if (cityPageFirst) {
      return cityPageFirst;
    }
  }

  const category = await getCategoryBySlug(slug);
  if (category) {
    return category;
  }

  const cityPage = await getCityPageBySlug(slug);
  if (cityPage) {
    return cityPage;
  }

  const cmsPage = await getCmsPageBySlug(slug);
  if (cmsPage) {
    return cmsPage;
  }

  return null;
}

function buildMetadataFromSeo({
  titleFallback,
  descriptionFallback = "",
  seo = {},
  canonicalPath = "/",
}) {
  return {
    title: seo.metaTitle || titleFallback,
    description: seo.metaDescription || descriptionFallback,
    alternates: {
      canonical: resolveCanonicalUrl({
        canonical: seo.canonical,
        pathname: canonicalPath,
      }),
    },
    robots:
      seo.index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
  };
}

export async function generateMetadata({ params }) {
  const resolved = await resolveSlug(params.slug);

  if (!resolved) {
    return {
      title: "Page Not Found | LaptopEx",
    };
  }

  if (resolved.type === "category") {
    return buildMetadataFromSeo({
      titleFallback: resolved.data.name || "LaptopEx",
      descriptionFallback: resolved.data.description || "",
      seo: resolved.data.seo || {},
      canonicalPath: `/${resolved.data.slug || params.slug}`,
    });
  }

  if (resolved.type === "city-page") {
    return buildMetadataFromSeo({
      titleFallback: resolved.data.cityName || "LaptopEx",
      seo: resolved.data.seo || {},
      canonicalPath: `/${resolved.data.slug || params.slug}`,
    });
  }

  return buildMetadataFromSeo({
    titleFallback: resolved.data.title || "LaptopEx",
    seo: resolved.data.seo || {},
    canonicalPath: `/${resolved.data.slug || params.slug}`,
  });
}

export default async function DynamicSlugPage({ params, searchParams }) {
  const resolved = await resolveSlug(params.slug);

  if (!resolved) {
    notFound();
  }

  if (resolved.type === "category") {
    return (
      <>
        <WebsiteHeader />
        <CategoryPage category={resolved.data} slug={params.slug} searchParams={searchParams} />
        <WebsiteFooter />
      </>
    );
  }

  if (resolved.type === "city-page") {
    if (resolved.data.templateKey) {
      return (
        <>
          <WebsiteHeader />
          <CityTemplateRenderer cityPage={resolved.data} />
          <WebsiteFooter />
        </>
      );
    }

    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <SectionRenderer sections={resolved.data.sections} />
        <FaqSection faq={resolved.data.faq} />
      </main>
    );
  }

  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 md:py-12">
        <SectionRenderer sections={resolved.data.sections} />
      </main>
      <WebsiteFooter />
    </>
  );
}
