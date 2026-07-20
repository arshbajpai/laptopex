import Image from "next/image";
import Link from "next/link";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import LaptopexErrorSearchForm from "@/components/public/layout/LaptopexErrorSearchForm";
import FaIcon from "@/components/shared/FaIcon";
import { HEADER_MENU, SHOP_BY_BRAND_ITEMS, SHOP_BY_PRICE_ITEMS } from "@/config/website-static-content";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";

function formatPrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "0.00";
  }

  return amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getLocationLinks() {
  const locationMenu = HEADER_MENU.find((item) => item.label === "Shop By Location");
  return Array.isArray(locationMenu?.items) ? locationMenu.items.slice(0, 5) : [];
}

function getRecommendationHeading({ context, matchType }) {
  if (matchType === "series" && context?.brand?.label && context?.series?.label) {
    return `Similar ${context.brand.label} ${context.series.label} Laptops`;
  }

  if (matchType === "brand" && context?.brand?.label) {
    return `Top ${context.brand.label} Refurbished Laptops`;
  }

  return "Trending Refurbished Laptops";
}

function getRecommendationDescription({ context, matchType }) {
  if (matchType === "series" && context?.brand?.label && context?.series?.label) {
    return `The old ${context.brand.label} ${context.series.label} model is gone, but these live options are close matches.`;
  }

  if (matchType === "brand" && context?.brand?.label) {
    return `We could not find the same series, so here are currently live ${context.brand.label} options.`;
  }

  return "We could not detect the exact model from this URL, so here are popular live options from LaptopEx.";
}

function getSearchDefaultValue(context) {
  if (context?.brand?.label && context?.series?.label) {
    return `${context.brand.label} ${context.series.label}`;
  }
  return context?.brand?.label || "";
}

function ProductCard({ product }) {
  const comparePrice = Number(product.comparePrice);
  const basePrice = Number(product.basePrice);
  const showCompare = Number.isFinite(comparePrice) && comparePrice > basePrice;
  const primaryImage = product.images?.[0] || "";
  const secondaryImage = product.images?.[1] || primaryImage;
  const hasHoverImage = Boolean(secondaryImage && secondaryImage !== primaryImage);
  const primaryImageUnoptimized = !canUseNextImageOptimization(primaryImage);
  const secondaryImageUnoptimized = !canUseNextImageOptimization(secondaryImage);
  const productHref = `/product/${product.slug}`;

  return (
    <article className="group rounded-[10px] border border-[#e3e6eb] bg-white p-5 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(0,0,0,0.10)]">
      <Link href={productHref} className="block">
        {primaryImage ? (
          <div className="relative mx-auto h-[224px] w-full max-w-[280px] overflow-hidden rounded-[6px] bg-white sm:h-[184px] sm:max-w-[235px] lg:h-[192px] lg:max-w-[245px]">
            <Image
              src={primaryImage}
              alt={product.title}
              fill
              sizes="(max-width: 640px) 280px, (max-width: 1024px) 235px, 245px"
              unoptimized={primaryImageUnoptimized}
              className={`absolute inset-0 h-full w-full object-contain object-bottom transition-all duration-300 scale-[1.16] translate-y-2 sm:scale-[1.08] lg:translate-y-3 lg:scale-[1.12] ${
                hasHoverImage ? "group-hover:opacity-0" : ""
              }`}
            />
            {hasHoverImage ? (
              <Image
                src={secondaryImage}
                alt={`${product.title} alternate image`}
                fill
                sizes="(max-width: 640px) 280px, (max-width: 1024px) 235px, 245px"
                unoptimized={secondaryImageUnoptimized}
                className="absolute inset-0 h-full w-full object-contain object-bottom opacity-0 transition-all duration-300 group-hover:opacity-100 scale-[1.16] translate-y-2 sm:scale-[1.08] lg:translate-y-3 lg:scale-[1.12]"
              />
            ) : null}
          </div>
        ) : (
          <div className="mx-auto h-[224px] w-full max-w-[280px] rounded bg-slate-100 sm:h-[184px] sm:max-w-[235px] lg:h-[192px] lg:max-w-[245px]" />
        )}
      </Link>

      <div className="mt-2.5 inline-flex items-center justify-center rounded-md border border-[#ff8b2b] px-3 py-1 text-[14px] font-semibold text-[#ff7f00] md:mt-3 md:text-[15px]">
        <span className="mr-2 text-[13px] text-[#4aa3ff]">&#128737;</span>
        {product.warrantyLabel || "3 Year Warranty"}
      </div>

      <Link
        href={productHref}
        className="mt-3 block min-h-[48px] px-[5px] text-[16px] font-semibold leading-[1.4] text-[#222222]"
      >
        {product.title}
      </Link>

      <div className="mt-2 flex items-center justify-center gap-2 text-[18px] font-semibold leading-[1.3] text-[#222222]">
        {showCompare ? (
          <span className="text-[16px] font-normal text-[#989898] line-through">{`INR ${formatPrice(comparePrice)}`}</span>
        ) : null}
        <span>{`INR ${formatPrice(basePrice)}`}</span>
      </div>

      <div className="mt-1 text-[18px] leading-none text-[#f39c4a]">
        {"\u2605".repeat(5)}
      </div>

      <Link
        href={productHref}
        className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-md bg-black px-4 py-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#111111]"
      >
        View Details
      </Link>
    </article>
  );
}

function QuickLinkGroup({ title, links }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      <div className="mt-3 space-y-2">
        {links.map((item) => (
          <Link
            key={`${title}-${item.href}-${item.label || item.title}`}
            href={item.href}
            className="block rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 transition hover:border-[#ead585] hover:bg-[#ead585]/25 hover:text-slate-900"
          >
            {item.label || item.title}
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function Laptopex410GonePage({ recommendationData }) {
  const context = recommendationData?.context || {};
  const products = Array.isArray(recommendationData?.products) ? recommendationData.products : [];
  const matchType = recommendationData?.matchType || "trending";
  const heading = getRecommendationHeading({ context, matchType });
  const description = getRecommendationDescription({ context, matchType });
  const searchDefaultValue = getSearchDefaultValue(context);
  const locationLinks = getLocationLinks();

  return (
    <>
      <WebsiteHeader />
      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif] md:pb-16 md:pt-[calc(64px+3rem)]">
        <section className="mx-auto w-full max-w-[1200px] animate-[laptopex404Fade_450ms_ease-out] rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-10">
          <header className="mx-auto max-w-3xl text-center">
            <p className="text-7xl font-black tracking-tight text-[#f6b500] md:text-8xl">410</p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900 md:text-4xl">
              This Model Is No Longer Available
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-600 md:text-base">
              You can still explore similar refurbished laptop options that are currently available.
            </p>
          </header>

          {products.length > 0 ? (
            <section className="mt-10">
              <div className="text-center">
                <h2 className="text-[24px] font-bold leading-tight text-black md:text-[30px]">
                  {heading}
                </h2>
                <div className="lp-section-underline mx-auto mt-3" />
                <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-slate-600 md:text-base">
                  {description}
                </p>
              </div>

              <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product._id} product={product} />
                ))}
              </div>
            </section>
          ) : null}

          <LaptopexErrorSearchForm
            searchInputId="laptopex-410-search"
            defaultValue={searchDefaultValue}
          />

          <section className="mt-8 grid gap-4 md:grid-cols-3">
            <QuickLinkGroup title="Browse by Brand" links={SHOP_BY_BRAND_ITEMS.slice(0, 3)} />
            <QuickLinkGroup title="Browse by Price" links={SHOP_BY_PRICE_ITEMS.slice(0, 4)} />
            <QuickLinkGroup title="Browse by Location" links={locationLinks} />
          </section>

          <section className="mt-8 grid gap-3 rounded-xl border border-[#ead585] bg-[#ead585]/30 p-5 md:grid-cols-4">
            {[
              { icon: "fa-award", label: "3 Year Warranty" },
              { icon: "fa-retweet", label: "20 Days Return" },
              { icon: "fa-handshake", label: "90+ Channel Partners" },
              { icon: "fa-headset", label: "Support Across India" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 rounded-lg bg-white/70 p-3">
                <FaIcon
                  aria-hidden="true"
                  iconClassName={`fas ${item.icon}`}
                  className="text-[22px] text-[#f7a400]"
                />
                <span className="text-sm font-semibold text-slate-900">{item.label}</span>
              </div>
            ))}
          </section>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="rounded-lg bg-[#ead585] px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] md:text-base"
            >
              Go to Home
            </Link>
            <Link
              href="/store"
              className="rounded-lg border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-[#ead585] hover:bg-[#ead585]/25 md:text-base"
            >
              Browse Store
            </Link>
            <Link
              href="/blogs"
              className="rounded-lg border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-[#ead585] hover:bg-[#ead585]/25 md:text-base"
            >
              Read Blogs
            </Link>
          </div>
        </section>

        <style>{`
          @keyframes laptopex404Fade {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}</style>
      </main>
      <WebsiteFooter />
    </>
  );
}
