import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import SectionRenderer from "@/components/SectionRenderer";
import FaqSection from "@/components/sections/FaqSection";
import CategoryPage from "@/components/public/CategoryPage";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import LegalPageLayout from "@/components/public/legal/LegalPageLayout";
import BlogDetailRenderer, {
  generateBlogDetailMetadata,
} from "@/components/public/blog/BlogDetailRenderer";
import {
  parseBlogListingQuery,
  renderBlogListingPage,
  resolveBlogCategory,
} from "@/components/public/blog/BlogListingPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { fetchFromApi } from "@/utils/serverApi";
import { resolveCanonicalUrl } from "@/utils/seo";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import CityPage from "@/models/CityPage";
import { isAdminRequestFromCookieStore, toRenderableCityPage } from "@/utils/cityPageAccess";
import { buildCityPageStructuredDataGraph } from "@/utils/cityStructuredData";
import { extractPolicyHtmlFromSections } from "@/utils/legalPageContent";
import { isStaticPolicySlug } from "@/config/static-pages-config";
import { generatePolicySchema } from "@/utils/PolicySchema";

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

async function getBlogBySlug(slug) {
  await connectToDatabase();

  const now = new Date();
  const blog = await Blog.findOne({
    slug,
    isDeleted: false,
    isActive: true,
    $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
  })
    .select("slug")
    .lean();

  if (!blog) {
    return null;
  }

  return {
    type: "blog",
    data: blog,
  };
}

async function getBlogCategoryBySlug(slug) {
  const category = await resolveBlogCategory(slug);
  if (!category) {
    return null;
  }

  return {
    type: "blog-category",
    data: category,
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

  const blog = await getBlogBySlug(slug);
  if (blog) {
    return blog;
  }

  const blogCategory = await getBlogCategoryBySlug(slug);
  if (blogCategory) {
    return blogCategory;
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

  if (resolved.type === "blog") {
    return generateBlogDetailMetadata(resolved.data.slug || params.slug);
  }

  if (resolved.type === "blog-category") {
    const categorySlug = resolved?.data?.slug || params.slug;
    const categoryName = resolved?.data?.name || "Blog";
    return {
      title: `${categoryName} Blogs | LaptopEx`,
      description: `Read ${categoryName} guides and insights from LaptopEx.`,
      alternates: {
        canonical: resolveCanonicalUrl({
          pathname: `/${categorySlug}`,
        }),
      },
      robots: { index: true, follow: true },
    };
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
    const citySchemaGraph = await buildCityPageStructuredDataGraph(resolved.data, {
      slug: params.slug,
    });

    if (resolved.data.templateKey) {
      return (
        <>
          {citySchemaGraph ? (
            <script
              id={`laptopex-city-schema-${resolved.data.slug || params.slug}`}
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(citySchemaGraph) }}
            />
          ) : null}
          <WebsiteHeader />
          <CityTemplateRenderer cityPage={resolved.data} />
          <WebsiteFooter />
        </>
      );
    }

    return (
      <>
        {citySchemaGraph ? (
          <script
            id={`laptopex-city-schema-${resolved.data.slug || params.slug}`}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(citySchemaGraph) }}
          />
        ) : null}
        <main className="mx-auto max-w-7xl px-4 py-6">
          <SectionRenderer sections={resolved.data.sections} />
          <FaqSection faq={resolved.data.faq} />
        </main>
      </>
    );
  }

  if (resolved.type === "blog") {
    return <BlogDetailRenderer slug={resolved.data.slug || params.slug} searchParams={searchParams} />;
  }

  if (resolved.type === "blog-category") {
    const page = parseBlogListingQuery(searchParams);
    return renderBlogListingPage({ categorySlug: resolved.data.slug || params.slug, page });
  }

  if (resolved.type === "cms-page") {
    const pageSlug = resolved.data?.slug || params.slug;
    if (isStaticPolicySlug(pageSlug)) {
      const legalContentHtml = extractPolicyHtmlFromSections(resolved.data?.sections);
      const policySchema = generatePolicySchema(
        resolved.data?.title || "Policy",
        pageSlug,
        resolved.data?.seo?.metaDescription || "",
      );

      return (
        <>
          <script
            id={`laptopex-policy-schema-${pageSlug}`}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(policySchema) }}
          />
          <WebsiteHeader />
          <LegalPageLayout
            title={resolved.data?.title || "Policy"}
            slug={pageSlug}
            description={resolved.data?.seo?.metaDescription || ""}
            contentHtml={legalContentHtml}
            updatedAt={resolved.data?.updatedAt || resolved.data?.createdAt || ""}
          />
          <WebsiteFooter />
        </>
      );
    }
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
