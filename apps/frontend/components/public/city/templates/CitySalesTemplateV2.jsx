import CityBrandRowsSection from "@/components/public/city/CityBrandRowsSection";
import CityChannelPartnersSection from "@/components/public/city/CityChannelPartnersSection";
import CityHeroBannerSection from "@/components/public/city/CityHeroBannerSection";
import CityIntroSection from "@/components/public/city/CityIntroSection";
import CityPartnerLeadSection from "@/components/public/city/CityPartnerLeadSection";
import CityQuoteFormSection from "@/components/public/city/CityQuoteFormSection";
import CityTopDealsSection from "@/components/public/city/CityTopDealsSection";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";
import HomeBlogsSection from "@/components/public/home/HomeBlogsSection";
import HappyCustomersSection from "@/components/public/home/HappyCustomersSection";
import GoogleReviewsSection from "@/components/public/home/GoogleReviewsSection";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import DelhiBuyingGuide, { DelhiContents } from "@/components/public/city/DelhiBuyingGuide";

const ENABLE_PUBLIC_INLINE_EDIT = process.env.NEXT_PUBLIC_ENABLE_PUBLIC_INLINE_EDIT !== "false";

export default async function CitySalesTemplateV2({ cityPage }) {
  const cityName = cityPage?.cityName || "City";
  const isDelhi = cityPage?.slug === "second-hand-laptop-in-delhi";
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

      {isDelhi && <nav aria-label="Breadcrumb" className="mx-auto max-w-6xl px-4 pt-4 text-sm"><a href="/" className="underline">Home</a> / <span aria-current="page">Second Hand Laptop in Delhi</span></nav>}
      <CityIntroSection
        cityName={cityName}
        heading={refurbishedHeading}
        headingPath="refurbishedHeading"
        introText={content.refurbishedIntro}
        inlineEdit={inlineEdit}
      />

      {isDelhi && <DelhiContents />}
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

      {isDelhi && <div id="delhi-stock" className="scroll-mt-24" />}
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

      {isDelhi && <DelhiBuyingGuide faq={cityPage.faq} />}
      <CityTopDealsSection
        heading={content.topDealsHeading}
        description={content.topDealsDescription}
        infoCards={content.infoCards}
        inlineEdit={inlineEdit}
      />

      <HappyCustomersSection priorityCity={cityPage?.happyCustomersPriorityCity || ""} />
      <GoogleReviewsSection />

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
