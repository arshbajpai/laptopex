import Link from "next/link";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { fetchFromApi } from "@/utils/serverApi";
import { resolveCanonicalUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import FaIcon from "@/components/shared/FaIcon";

export const dynamic = "force-dynamic";

const FALLBACK_WHATSAPP = "https://wa.me/917303134098";
const CARDS_PER_BLOCK = 9;
const MAX_MIXED_ITEMS = 54;

const CTA_BANNERS = [
  {
    title: "Need Help Choosing The Right Refurbished Laptop?",
    text: "Talk to LaptopEx experts for the best configuration, fair pricing and fast assistance.",
    primaryLabel: "Chat on WhatsApp",
    secondaryLabel: "Get Expert Help",
    secondaryHref: "/support",
  },
  {
    title: "Planning Bulk Purchase For Team Or Office?",
    text: "Get GST billing support, business discounts and PAN India deployment for your company.",
    primaryLabel: "Get Bulk Quote",
    secondaryLabel: "Request Corporate Quote",
    secondaryHref: "/corporates",
  },
];

function toText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampRating(value) {
  const parsed = Math.round(toNumber(value, 5));
  return Math.max(1, Math.min(5, parsed));
}

function normalizeHappyCustomers(payload) {
  const rows = Array.isArray(payload?.items) ? payload.items : [];
  return rows
    .map((item, index) => {
      const imageUrl = toText(item?.imageUrl);
      if (!imageUrl) {
        return null;
      }

      const caption = toText(item?.caption) || "Real delivery by LaptopEx.";
      return {
        id: toText(item?.id) || `happy-${index}`,
        type: "happy_customer",
        title: caption,
        text: caption,
        imageUrl,
        fullImageUrl: toText(item?.fullImageUrl) || imageUrl,
        href: toText(item?.permalink) || imageUrl,
        altText: toText(item?.altText) || "Happy customer with LaptopEx laptop",
        rating: 5,
        timeLabel: "Delivered",
      };
    })
    .filter(Boolean);
}

function normalizeGoogleReviews(payload) {
  const rows = Array.isArray(payload?.reviews) ? payload.reviews : [];
  const reviewLink =
    toText(payload?.writeReviewUrlOverride) || toText(payload?.pageDetails?.writeReviewUrl) || "";

  return rows
    .map((item, index) => ({
      id: toText(item?.id) || `google-${index}`,
      type: "google_review",
      title: toText(item?.name) || "LaptopEx Customer",
      text: toText(item?.text),
      imageUrl: "",
      fullImageUrl: "",
      href: reviewLink,
      altText: "",
      rating: clampRating(item?.rating),
      timeLabel: toText(item?.relativeTime) || "recently",
    }))
    .filter((item) => item.text);
}

function interleaveItems(left = [], right = []) {
  const output = [];
  const maxLength = Math.max(left.length, right.length);

  for (let index = 0; index < maxLength; index += 1) {
    if (left[index]) {
      output.push(left[index]);
    }
    if (right[index]) {
      output.push(right[index]);
    }
  }

  return output;
}

function getHappyImageClass(index) {
  const variants = [
    "h-[240px] sm:h-[280px]",
    "h-[280px] sm:h-[320px]",
    "h-[300px] sm:h-[360px]",
    "h-[260px] sm:h-[300px]",
  ];
  return variants[index % variants.length];
}

function buildReviewBlocks(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const blocks = [];
  for (let cursor = 0; cursor < items.length; cursor += CARDS_PER_BLOCK) {
    blocks.push(items.slice(cursor, cursor + CARDS_PER_BLOCK));
  }
  return blocks;
}

function buildReviewsPageSchema({
  canonicalUrl,
  happyCustomers = [],
  googleReviews = [],
  cards = [],
}) {
  const siteUrl = resolveCanonicalUrl({ pathname: "/" });
  const reviewItems = googleReviews.slice(0, 20);
  const aggregateCount = reviewItems.length;
  const averageRating =
    aggregateCount > 0
      ? Number(
          (
            reviewItems.reduce((sum, item) => sum + clampRating(item?.rating), 0) / aggregateCount
          ).toFixed(1),
        )
      : 5;

  const itemListElement = cards.slice(0, 30).map((item, index) => {
    if (item?.type === "happy_customer") {
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "ImageObject",
          contentUrl: item.fullImageUrl || item.imageUrl,
          thumbnailUrl: item.imageUrl,
          caption: item.title,
          description: item.text,
        },
      };
    }

    return {
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Review",
        author: {
          "@type": "Person",
          name: item.title,
        },
        reviewBody: item.text,
        reviewRating: {
          "@type": "Rating",
          ratingValue: clampRating(item.rating),
          bestRating: 5,
          worstRating: 1,
        },
      },
    };
  });

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}#organization`,
        name: "LaptopEx",
        url: siteUrl,
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}#website`,
        url: siteUrl,
        name: "LaptopEx",
        publisher: {
          "@id": `${siteUrl}#organization`,
        },
      },
      {
        "@type": "CollectionPage",
        "@id": `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: "Customer Reviews | LaptopEx",
        headline: "Customer Reviews and #HappyCustomers",
        description:
          "Read verified Google reviews and view real LaptopEx customer deliveries from #HappyCustomers.",
        inLanguage: "en-IN",
        isPartOf: {
          "@id": `${siteUrl}#website`,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: siteUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Reviews",
            item: canonicalUrl,
          },
        ],
      },
      {
        "@type": "ItemList",
        "@id": `${canonicalUrl}#feed`,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        numberOfItems: itemListElement.length,
        itemListElement,
      },
      ...(aggregateCount > 0
        ? [
            {
              "@type": "AggregateRating",
              "@id": `${canonicalUrl}#aggregate-rating`,
              itemReviewed: {
                "@id": `${siteUrl}#organization`,
              },
              ratingValue: averageRating,
              reviewCount: aggregateCount,
              bestRating: 5,
              worstRating: 1,
            },
          ]
        : []),
      ...reviewItems.slice(0, 12).map((item, index) => ({
        "@type": "Review",
        "@id": `${canonicalUrl}#google-review-${index + 1}`,
        itemReviewed: {
          "@id": `${siteUrl}#organization`,
        },
        author: {
          "@type": "Person",
          name: item.title,
        },
        reviewBody: item.text,
        reviewRating: {
          "@type": "Rating",
          ratingValue: clampRating(item.rating),
          bestRating: 5,
          worstRating: 1,
        },
      })),
      ...happyCustomers.slice(0, 12).map((item, index) => ({
        "@type": "ImageObject",
        "@id": `${canonicalUrl}#happy-customer-${index + 1}`,
        contentUrl: item.fullImageUrl || item.imageUrl,
        thumbnailUrl: item.imageUrl,
        caption: item.title,
        description: item.text,
      })),
    ],
  };
}

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/reviews",
    fallbackTitle: "Customer Reviews & #HappyCustomers | LaptopEx",
    fallbackDescription:
      "Explore real customer deliveries and verified Google reviews from LaptopEx in one collage feed.",
    seo: {
      ogTitle: "Customer Reviews & #HappyCustomers | LaptopEx",
      ogDescription:
        "Read what real LaptopEx customers say and explore delivered laptop stories in one place.",
    },
    globalDefaults,
  });
}

export default async function ReviewsPage() {
  const [happyPayload, googlePayload] = await Promise.all([
    fetchFromApi("/api/instagram-feed?limit=36&offset=0"),
    fetchFromApi("/api/google-reviews?limit=30&placement=reviews-page"),
  ]);

  const happyCustomers = normalizeHappyCustomers(happyPayload);
  const googleReviews = normalizeGoogleReviews(googlePayload);
  const mixedItems = interleaveItems(happyCustomers, googleReviews).slice(0, MAX_MIXED_ITEMS);
  const reviewBlocks = buildReviewBlocks(mixedItems);
  const canonicalUrl = resolveCanonicalUrl({ pathname: "/reviews" });

  const pageSchema = buildReviewsPageSchema({
    canonicalUrl,
    happyCustomers,
    googleReviews,
    cards: mixedItems,
  });

  return (
    <>
      <script
        id="laptopex-reviews-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pageSchema) }}
      />
      <WebsiteHeader />
      <main className="mx-auto max-w-[1260px] px-4 pb-14 pt-24 md:pt-28">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-[#fffdf2] to-white px-5 py-8 text-center shadow-sm md:px-10 md:py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            LaptopEx Community
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900 md:text-5xl">
            Customer Reviews & #HappyCustomers
          </h1>
          <div className="lp-section-underline mx-auto mt-3" />
          <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-slate-600 md:text-lg">
            Real deliveries and verified feedback, mixed together to show actual LaptopEx customer
            experiences.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <div className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800">
              {happyCustomers.length}+ Happy Customer Photos
            </div>
            <div className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800">
              {googleReviews.length}+ Google Reviews
            </div>
            <Link
              href="/store"
              className="rounded-full border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Explore Store
            </Link>
          </div>
        </section>

        {reviewBlocks.length === 0 ? (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">Reviews are updating</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-600 md:text-base">
              New reviews and customer deliveries are being refreshed. Please check back shortly.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <a
                href={FALLBACK_WHATSAPP}
                data-laptopex-whatsapp-link="1"
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-[#0a7c3a] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#096a32]"
              >
                <FaIcon iconClassName="fa-brands fa-whatsapp" className="mr-2" aria-hidden="true" />
                Chat on WhatsApp
              </a>
              <Link
                href="/support"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Raise Enquiry
              </Link>
            </div>
          </section>
        ) : null}

        {reviewBlocks.map((block, blockIndex) => {
          const showCta = blockIndex < reviewBlocks.length - 1;
          const cta = CTA_BANNERS[blockIndex % CTA_BANNERS.length];
          return (
            <section key={`reviews-block-${blockIndex}`} className="mt-6">
              <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
                {block.map((item, itemIndex) => {
                  if (item.type === "happy_customer") {
                    return (
                      <article
                        key={item.id}
                        className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <a href={item.href} target="_blank" rel="noopener noreferrer">
                          <img
                            src={item.imageUrl}
                            alt={item.altText}
                            loading="lazy"
                            className={`${getHappyImageClass(itemIndex)} w-full object-cover transition duration-300 hover:scale-[1.03]`}
                          />
                        </a>
                        <div className="space-y-2 p-4">
                          <div className="inline-flex items-center rounded-full bg-[#ead585] px-2.5 py-1 text-xs font-semibold text-slate-900">
                            #HappyCustomers
                          </div>
                          <p className="line-clamp-3 text-sm font-medium leading-6 text-slate-800">
                            {item.title}
                          </p>
                        </div>
                      </article>
                    );
                  }

                  return (
                    <article
                      key={item.id}
                      className="mb-4 break-inside-avoid rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-semibold text-slate-900">{item.title}</p>
                          <p className="text-xs text-slate-500">{item.timeLabel}</p>
                        </div>
                        <span className="rounded-full border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          Google
                        </span>
                      </div>
                      <div className="mt-2 text-[15px] leading-none text-[#f39c4a]">
                        {"\u2605".repeat(item.rating)}
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-700">{item.text}</p>
                      {item.href ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex text-sm font-semibold text-[#0B3C5D] hover:underline"
                        >
                          View on Google
                        </a>
                      ) : null}
                    </article>
                  );
                })}
              </div>

              {showCta ? (
                <article className="mt-2 rounded-2xl border border-[#d8bf6a] bg-[#ead585] p-6 shadow-sm md:p-7">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 md:text-2xl">{cta.title}</h2>
                      <p className="mt-2 max-w-3xl text-sm text-slate-700 md:text-base">{cta.text}</p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <a
                        href={FALLBACK_WHATSAPP}
                        data-laptopex-whatsapp-link="1"
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg bg-[#0a7c3a] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#096a32]"
                      >
                        <FaIcon iconClassName="fa-brands fa-whatsapp" className="mr-2" aria-hidden="true" />
                        {cta.primaryLabel}
                      </a>
                      <Link
                        href={cta.secondaryHref}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                      >
                        {cta.secondaryLabel}
                      </Link>
                    </div>
                  </div>
                </article>
              ) : null}
            </section>
          );
        })}
      </main>
      <WebsiteFooter />
    </>
  );
}
