import CityBrandRowsSection from "@/components/public/city/CityBrandRowsSection";
import CityChannelPartnersSection from "@/components/public/city/CityChannelPartnersSection";
import CityIntroSection from "@/components/public/city/CityIntroSection";
import CityOfficeMapSection from "@/components/public/city/CityOfficeMapSection";
import CityTopDealsSection from "@/components/public/city/CityTopDealsSection";
import BusinessQuoteSection from "@/components/public/home/BusinessQuoteSection";
import CorporateBulkOfferSection from "@/components/public/home/CorporateBulkOfferSection";
import HomeBlogsSection from "@/components/public/home/HomeBlogsSection";
import HomeHeroSection from "@/components/public/home/HomeHeroSection";
import PriceGuaranteeSection from "@/components/public/home/PriceGuaranteeSection";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import ShopByBrandPriceSection from "@/components/public/home/ShopByBrandPriceSection";
import WhyLaptopexSection from "@/components/public/home/WhyLaptopexSection";
import DeferredClientMount from "@/components/public/layout/DeferredClientMount";
import LazyProductDataSetGridSection from "@/components/public/home/LazyProductDataSetGridSection";
import LazyHappyCustomersSection from "@/components/public/home/LazyHappyCustomersSection";
import LazyGoogleReviewsSection from "@/components/public/home/LazyGoogleReviewsSection";
import { resolveCityTemplateRuntimeData } from "@/components/public/city/templateRuntime";

const ENABLE_PUBLIC_INLINE_EDIT = process.env.NEXT_PUBLIC_ENABLE_PUBLIC_INLINE_EDIT !== "false";

export default async function CitySalesTemplate({ cityPage }) {
  const cityName = cityPage?.cityName || "City";
  const content = cityPage?.content || {};
  const heroHome = content?.heroHome || {};
  const trendingHeading =
    content?.trendingHeading || `Top Trending Second Hand Laptops In ${cityName}`;
  const premiumThreeYearHeading =
    content?.premiumThreeYearHeading || "Premium A++ Quality Laptops 3-Year Warranty";
  const premiumOneYearHeading =
    content?.premiumOneYearHeading || "Premium A++ Quality Laptops 1-Year Warranty";
  const refurbishedHeading =
    content?.refurbishedHeading || `Refurbished Laptops In ${cityName}`;
  const trendingLimit = Number.isFinite(Number(content?.trendingLimit))
    ? Math.min(Math.max(Number(content?.trendingLimit), 1), 20)
    : 8;
  const premiumThreeYearLimit = Number.isFinite(Number(content?.premiumThreeYearLimit))
    ? Math.min(Math.max(Number(content?.premiumThreeYearLimit), 1), 20)
    : 8;
  const premiumOneYearLimit = Number.isFinite(Number(content?.premiumOneYearLimit))
    ? Math.min(Math.max(Number(content?.premiumOneYearLimit), 1), 20)
    : 8;
  const inlineEdit = {
    enabled: ENABLE_PUBLIC_INLINE_EDIT && Boolean(cityPage?.id || cityPage?._id),
    cityPageId: cityPage?.id || cityPage?._id || "",
  };
  const { trendingSlug, premiumThreeYearSlug, premiumOneYearSlug, cityLinks } =
    await resolveCityTemplateRuntimeData({
      datasets: cityPage?.datasets || {},
      includePremiumDataSets: true,
    });

  return (
    <main className="bg-slate-50">
      <HomeHeroSection
        titlePrefix={heroHome?.titlePrefix || "BUY REFURBISHED LAPTOPS WITH"}
        highlightText={heroHome?.highlightText || `3 YEAR WARRANTY IN ${cityName.toUpperCase()}`}
        subtitle={
          heroHome?.subtitle || "Get Free Trial Before Buying, No Need To Pay If You are Not Satisfied."
        }
        imageUrl={
          heroHome?.imageUrl ||
          "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp"
        }
        imageAlt={heroHome?.imageAlt || "second hand laptop"}
        inlineEdit={inlineEdit}
        inlinePathBase="heroHome"
      />

      <WhyLaptopexSection content={content} inlineEdit={inlineEdit} />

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

      <PriceGuaranteeSection />

      <DeferredClientMount delayMs={800}>
        <LazyProductDataSetGridSection
          dataSetSlug={premiumThreeYearSlug}
          title={premiumThreeYearHeading}
          warrantyLabel="3 Year Warranty"
          limit={premiumThreeYearLimit}
          inlineEdit={inlineEdit}
          titleInline={{
            scope: "content",
            path: "premiumThreeYearHeading",
            modalTitle: "Edit 3-Year warranty section heading",
          }}
          dataSetInline={{
            scope: "datasets",
            path: "premiumThreeYear",
            modalTitle: "Edit 3-Year warranty product data set slug",
          }}
          limitInline={{
            scope: "content",
            path: "premiumThreeYearLimit",
            modalTitle: "Select 3-Year section product limit",
          }}
        />
      </DeferredClientMount>

      <CorporateBulkOfferSection />

      <DeferredClientMount delayMs={1100}>
        <LazyProductDataSetGridSection
          dataSetSlug={premiumOneYearSlug}
          title={premiumOneYearHeading}
          warrantyLabel="1 Year Warranty"
          limit={premiumOneYearLimit}
          inlineEdit={inlineEdit}
          titleInline={{
            scope: "content",
            path: "premiumOneYearHeading",
            modalTitle: "Edit 1-Year warranty section heading",
          }}
          dataSetInline={{
            scope: "datasets",
            path: "premiumOneYear",
            modalTitle: "Edit 1-Year warranty product data set slug",
          }}
          limitInline={{
            scope: "content",
            path: "premiumOneYearLimit",
            modalTitle: "Select 1-Year section product limit",
          }}
        />
      </DeferredClientMount>

      <CityTopDealsSection
        heading={content.topDealsHeading}
        description={content.topDealsDescription}
        infoCards={content.infoCards}
        inlineEdit={inlineEdit}
      />

      <DeferredClientMount delayMs={1300}>
        <LazyHappyCustomersSection />
      </DeferredClientMount>
      <BusinessQuoteSection />
      <DeferredClientMount delayMs={1500}>
        <LazyGoogleReviewsSection />
      </DeferredClientMount>
      <ShopByBrandPriceSection />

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
      <CityChannelPartnersSection
        heading={content.channelPartnersHeading}
        description={content.channelPartnersDescription}
        cityLinks={cityLinks}
        inlineEdit={inlineEdit}
      />

      <HomeBlogsSection />
      <CityOfficeMapSection
        heading={content.office?.heading}
        address={content.office?.address}
        mapEmbedUrl={content.office?.mapEmbedUrl}
        inlineEdit={inlineEdit}
      />
    </main>
  );
}
