import "./content.css";
import { notFound } from "next/navigation";
import { cache } from "react";
import SectionRenderer from "@/components/SectionRenderer";
import FaqSection from "@/components/sections/FaqSection";
import CategoryPage from "@/components/public/CategoryPage";
import { brandMetadata, listingBrand } from "@/components/public/category/brandListing";
import CityTemplateRenderer from "@/components/public/city/CityTemplateRenderer";
import LegalPageLayout from "@/components/public/legal/LegalPageLayout";
import BlogDetailRenderer, {
  generateBlogDetailMetadata,
} from "@/components/public/blog/BlogDetailRenderer";
import PublicAdminEditLink from "@/components/public/admin/PublicAdminEditLink";
import {
  parseBlogListingQuery,
  renderBlogListingPage,
  resolveBlogCategory,
} from "@/components/public/blog/BlogListingPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { fetchFromApi } from "@/utils/serverApi";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import connectToDatabase from "@/lib/mongodb";
import Blog from "@/models/Blog";
import Category from "@/models/Category";
import CityPage from "@/models/CityPage";
import CustomerFeed from "@/models/CustomerFeed";
import Page from "@/models/Page";
import { toRenderableCityPage } from "@/utils/cityPageAccess";
import { buildCityPageStructuredDataGraph } from "@/utils/cityStructuredData";
import { assertStaticParams, connectForStaticParams } from "@/utils/staticParamsGuard";
import { BANGALORE_OG_IMAGES } from "@/config/bangalore-seo";
import { extractPolicyHtmlFromSections } from "@/utils/legalPageContent";
import { isStaticPolicySlug } from "@/config/static-pages-config";
import { generatePolicySchema } from "@/utils/PolicySchema";

function normalizeMetadataText(value) {
  return String(value || "").trim();
}

function toAbsoluteMetadataImageUrl(value) {
  const normalized = normalizeMetadataText(value);
  if (!normalized) {
    return "";
  }
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  return `https://www.laptopex.com/${normalized.replace(/^\/+/, "")}`;
}

async function getBangaloreOgImageUrls() {
  try {
    await connectToDatabase();
    const customerImages = await CustomerFeed.find({
      status: "active",
      city: { $regex: /^bangalore$/i },
    })
      .sort({ displayOrder: 1, createdAt: -1 })
      .limit(3)
      .select("imagePath thumbnailPath")
      .lean();

    const urls = [
      ...BANGALORE_OG_IMAGES,
      ...customerImages.map((item) => item?.imagePath || item?.thumbnailPath),
    ]
      .map(toAbsoluteMetadataImageUrl)
      .filter(Boolean);

    return Array.from(new Set(urls)).map((url) => ({ url }));
  } catch {
    return BANGALORE_OG_IMAGES.map((url) => ({ url }));
  }
}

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
    return null;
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

const resolveSlug = cache(async (slug) => {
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
});

function normalizeSlugValue(value) {
  return String(value || "").trim().toLowerCase();
}

// ISR, 6 hours. The Gurgaon, Noida and Bangalore city pages render a live Google
// rating that a daily cron refreshes in the `gbpratings` collection; without a
// revalidate window the value freezes at build time and only moves on deploy.
//
// Six hours rather than one because the source job runs daily — finer precision
// buys nothing and costs regenerations. This route also serves ~290 other pages
// (categories, CMS pages, blogs); they simply pick up DB edits within 6h too,
// which is an improvement over deploy-only.
export const revalidate = 21600;

export async function generateStaticParams() {
  // Connection failures abort the build rather than silently yielding an empty
  // list — see utils/staticParamsGuard.js for why.
  const connected = await connectForStaticParams("[slug]");
  if (!connected) {
    return [];
  }

  try {
    const now = new Date();
    const [categoryRows, cityRows, pageRows, blogRows] = await Promise.all([
      Category.find({
        isDeleted: false,
        isActive: true,
      })
        .select("slug")
        .lean(),
      CityPage.find({
        isDeleted: false,
        status: "public",
      })
        .select("slug")
        .lean(),
      Page.find({
        isDeleted: false,
      })
        .select("slug pageType")
        .lean(),
      Blog.find({
        isDeleted: false,
        isActive: true,
        $or: [{ publishedAt: null }, { publishedAt: { $lte: now } }],
      })
        .select("slug categorySlug categorySlugs")
        .lean(),
    ]);

    const staticParams = [];
    const seenSlugs = new Set();
    const addSlug = (value) => {
      const slug = normalizeSlugValue(value);
      if (!slug || slug === "lenovo-second-hand-laptop" || seenSlugs.has(slug)) {
        return;
      }

      seenSlugs.add(slug);
      staticParams.push({ slug });
    };

    (Array.isArray(cityRows) ? cityRows : [])
      .map((item) => normalizeSlugValue(item?.slug))
      .filter((slug) => slug.startsWith("second-hand-laptop-in-"))
      .forEach(addSlug);

    (Array.isArray(categoryRows) ? categoryRows : []).forEach((item) => addSlug(item?.slug));
    (Array.isArray(cityRows) ? cityRows : []).forEach((item) => addSlug(item?.slug));
    (Array.isArray(pageRows) ? pageRows : [])
      .filter((item) => item?.pageType !== "home")
      .forEach((item) => addSlug(item?.slug));
    (Array.isArray(blogRows) ? blogRows : []).forEach((item) => addSlug(item?.slug));
    (Array.isArray(blogRows) ? blogRows : []).forEach((item) => addSlug(item?.categorySlug));
    (Array.isArray(blogRows) ? blogRows : []).forEach((item) => {
      const slugs = Array.isArray(item?.categorySlugs) ? item.categorySlugs : [];
      slugs.forEach((slug) => addSlug(slug));
    });

    // This route carries the city pages, categories, CMS pages and blog slugs —
    // by far the biggest slice of the site. An empty result here is the exact
    // failure that used to pass unnoticed.
    return assertStaticParams("[slug]", staticParams, { minimum: 50 });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Build aborted")) {
      throw error;
    }
    throw new Error(
      `Build aborted while generating static params for "[slug]": ${
        error?.message || "unknown error"
      }`,
    );
  }
}

function buildMetadataFromSeo({
  titleFallback,
  descriptionFallback = "",
  seo = {},
  canonicalPath = "/",
  globalDefaults = undefined,
}) {
  return buildMetadataWithGlobalSeo({
    seo,
    pathname: canonicalPath,
    fallbackTitle: titleFallback,
    fallbackDescription: descriptionFallback,
    globalDefaults,
  });
}

export async function generateMetadata({ params, searchParams }) {
  const resolved = await resolveSlug(params.slug);
  const globalDefaults = await getGlobalSeoDefaults();

  if (!resolved) {
    return {
      title: "Page Not Found | LaptopEx",
    };
  }

  if (resolved.type === "category") {
    const metadata = buildMetadataFromSeo({
      titleFallback: resolved.data.name || "LaptopEx",
      descriptionFallback: resolved.data.description || "",
      seo: resolved.data.seo || {},
      canonicalPath: `/${resolved.data.slug || params.slug}`,
      globalDefaults,
    });
    return listingBrand(params.slug) ? brandMetadata(metadata, params.slug, searchParams) : metadata;
  }

  if (resolved.type === "city-page") {
    const metadata = buildMetadataFromSeo({
      titleFallback: resolved.data.cityName || "LaptopEx",
      seo: resolved.data.seo || {},
      canonicalPath: `/${resolved.data.slug || params.slug}`,
      globalDefaults,
    });

    if (["second-hand-laptop-in-delhi", "second-hand-laptop-in-noida"].includes(resolved.data.slug)) {
      return { ...metadata, twitter: { card: "summary_large_image", title: metadata.openGraph.title, description: metadata.openGraph.description, images: metadata.openGraph.images } };
    }

    // Bangalore keeps a curated set of og:image files that no other city has;
    // everything else - title, description, canonical, og:url - comes from the
    // same seo fields as every other city page, so it is editable in the admin.
    // It used to override the title and description from constants, which meant
    // editing them in the CRM silently did nothing.
    if (resolved.data.slug === "second-hand-laptop-in-bangalore") {
      const images = [...new Set([resolved.data.seo?.ogImage, ...await getBangaloreOgImageUrls()].filter(Boolean))];
      return {
        ...metadata,
        twitter: { card: "summary_large_image", title: metadata.openGraph.title, description: metadata.openGraph.description, images },
        openGraph: {
          ...(metadata.openGraph || {}),
          type: "website",
          images,
        },
      };
    }

    return metadata;
  }

  if (resolved.type === "blog") {
    return generateBlogDetailMetadata(resolved.data.slug || params.slug);
  }

  if (resolved.type === "blog-category") {
    const categorySlug = resolved?.data?.slug || params.slug;
    const categoryName = resolved?.data?.name || "Blog";
    return {
      ...buildMetadataWithGlobalSeo({
        pathname: `/${categorySlug}`,
        fallbackTitle: `${categoryName} Blogs | LaptopEx`,
        fallbackDescription: `Read ${categoryName} guides and insights from LaptopEx.`,
        globalDefaults,
      }),
    };
  }

  return buildMetadataFromSeo({
    titleFallback: resolved.data.title || "LaptopEx",
    seo: resolved.data.seo || {},
    canonicalPath: `/${resolved.data.slug || params.slug}`,
    globalDefaults,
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
          <PublicAdminEditLink
            href={resolved.data?.id ? `/admin/city-pages/${resolved.data.id}` : ""}
            label="Edit City Page"
          />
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
          <PublicAdminEditLink href={`/admin/pages/static/${pageSlug}`} label="Edit Page" />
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
      <PublicAdminEditLink
        href={resolved.type === "cms-page" ? `/admin/pages/static/${resolved.data?.slug || params.slug}` : ""}
        label="Edit Page"
      />
      <main className="mx-auto max-w-7xl px-4 py-10 md:py-12">
        <SectionRenderer sections={resolved.data.sections} />
      </main>
      <WebsiteFooter />
    </>
  );
}
