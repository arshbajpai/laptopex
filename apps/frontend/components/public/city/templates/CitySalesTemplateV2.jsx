import CityBrandRowsSection from "@/components/public/city/CityBrandRowsSection";
import CityChannelPartnersSection from "@/components/public/city/CityChannelPartnersSection";
import CityHeroBannerSection from "@/components/public/city/CityHeroBannerSection";
import CityIntroSection from "@/components/public/city/CityIntroSection";
import CityPartnerLeadSection from "@/components/public/city/CityPartnerLeadSection";
import CityQuoteFormSection from "@/components/public/city/CityQuoteFormSection";
import CityTopDealsSection from "@/components/public/city/CityTopDealsSection";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";
import HomeBlogsSection from "@/components/public/home/HomeBlogsSection";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import DeferredClientMount from "@/components/public/layout/DeferredClientMount";
import LazyHappyCustomersSection from "@/components/public/home/LazyHappyCustomersSection";
import LazyGoogleReviewsSection from "@/components/public/home/LazyGoogleReviewsSection";

const ENABLE_PUBLIC_INLINE_EDIT = process.env.NEXT_PUBLIC_ENABLE_PUBLIC_INLINE_EDIT !== "false";

export default async function CitySalesTemplateV2({ cityPage }) {
  const cityName = cityPage?.cityName || "City";
  const content = cityPage?.content || {};
  const trendingHeading =
    content?.trendingHeading || `Top Trending Second Hand Laptops In ${cityName}`;
  const refurbishedHeading =
    content?.refurbishedHeading || `Refurbished Laptops In ${cityName}`;
  const trendingLimit = Number.isFinite(Number(content?.trendingLimit))
    ? Math.min(Math.max(Number(content?.trendingLimit), 1), 20)
    : 8;
  const inlineEdit = {
    enabled: ENABLE_PUBLIC_INLINE_EDIT && Boolean(cityPage?.id || cityPage?._id),
    cityPageId: cityPage?.id || cityPage?._id || "",
  };
  const { trendingSlug, cityLinks } = await resolveCityTemplateRuntimeData({
    datasets: cityPage?.datasets || {},
    includePremiumDataSets: false,
  });

  return (
    <main className="bg-slate-50">
      <CityHeroBannerSection
        title={content.hero?.title || `SECOND HAND LAPTOP IN ${cityName.toUpperCase()}`}
        features={content.hero?.features || []}
        imageUrl={content.hero?.imageUrl}
        imageAlt={content.hero?.imageAlt}
        callbackHref={content.hero?.callbackHref}
        callbackLabel={content.hero?.callbackLabel}
        chatHref={content.hero?.chatHref}
        chatLabel={content.hero?.chatLabel}
        inlineEdit={inlineEdit}
      />

      <CityIntroSection
        cityName={cityName}
        heading={refurbishedHeading}
        headingPath="refurbishedHeading"
        introText={content.refurbishedIntro}
        inlineEdit={inlineEdit}
      />

      <CityBrandRowsSection
        cityName={cityName}
        heading={content.brandsHeading}
        introText={content.brandsIntro}
        rows={content.brandRows}
        inlineEdit={inlineEdit}
      />

      <CityQuoteFormSection
        imageUrl={content.quote?.imageUrl}
        imageAlt={content.quote?.imageAlt}
        inlineEdit={inlineEdit}
      />

      <ProductDataSetGridSection
        dataSetSlug={trendingSlug}
        title={trendingHeading}
        description={content.trendingDescription}
        limit={trendingLimit}
        inlineEdit={inlineEdit}
        titleInline={{
          scope: "content",
          path: "trendingHeading",
          modalTitle: "Edit Top Trending section heading",
        }}
        descriptionInline={{
          scope: "content",
          path: "trendingDescription",
          modalTitle: "Edit Top Trending section description",
          modalRows: 6,
        }}
        dataSetInline={{
          scope: "datasets",
          path: "trending",
          modalTitle: "Edit Top Trending product data set slug",
        }}
        limitInline={{
          scope: "content",
          path: "trendingLimit",
          modalTitle: "Select Top Trending product limit",
        }}
      />

      <CityTopDealsSection
        heading={content.topDealsHeading}
        description={content.topDealsDescription}
        infoCards={content.infoCards}
        inlineEdit={inlineEdit}
      />

      <DeferredClientMount delayMs={1300}>
        <LazyHappyCustomersSection />
      </DeferredClientMount>
      <DeferredClientMount delayMs={1500}>
        <LazyGoogleReviewsSection />
      </DeferredClientMount>

      <CityChannelPartnersSection
        heading={content.channelPartnersHeading}
        description={content.channelPartnersDescription}
        cityLinks={cityLinks}
        inlineEdit={inlineEdit}
      />

      <HomeBlogsSection />

      <CityPartnerLeadSection
        heading={content.partnerCta?.heading}
        backgroundImage={content.partnerCta?.backgroundImage}
        inlineEdit={inlineEdit}
      />
    </main>
  );
}
