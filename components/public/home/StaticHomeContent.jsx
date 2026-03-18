import WhyLaptopexSection from "@/components/public/home/WhyLaptopexSection";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import PriceGuaranteeSection from "@/components/public/home/PriceGuaranteeSection";
import CorporateBulkOfferSection from "@/components/public/home/CorporateBulkOfferSection";
import BusinessQuoteSection from "@/components/public/home/BusinessQuoteSection";
import ShopByBrandPriceSection from "@/components/public/home/ShopByBrandPriceSection";
import MissionSection from "@/components/public/home/MissionSection";
import QuoteFaqSection from "@/components/public/home/QuoteFaqSection";
import HomeBlogsSection from "@/components/public/home/HomeBlogsSection";
import HomeHeroSection from "@/components/public/home/HomeHeroSection";
import DeferredClientMount from "@/components/public/layout/DeferredClientMount";
import LazyProductDataSetGridSection from "@/components/public/home/LazyProductDataSetGridSection";
import LazyHappyCustomersSection from "@/components/public/home/LazyHappyCustomersSection";
import LazyGoogleReviewsSection from "@/components/public/home/LazyGoogleReviewsSection";

function DeferredHomeSection({ children }) {
  return <div className="home-deferred-section">{children}</div>;
}

/**
 * @param {{ homePage?: Record<string, unknown>, inlineEdit?: Record<string, unknown> | null }} props
 */
export default async function StaticHomeContent({ homePage, inlineEdit = null }) {
  const safeHomePage = homePage && typeof homePage === "object" ? homePage : {};
  const content = safeHomePage?.content || {};
  const hero = content?.hero || {};
  const sections = content?.sections || {};
  const missionContent = content?.mission && typeof content.mission === "object" ? content.mission : {};
  const faqItems = Array.isArray(content?.faqItems) ? content.faqItems : [];
  const datasets = safeHomePage?.datasets || {};

  return (
    <main className="bg-slate-50">
      <HomeHeroSection
        titlePrefix={hero?.titlePrefix}
        highlightText={hero?.highlightText}
        subtitle={hero?.subtitle}
        imageUrl={hero?.imageUrl}
        imageAlt={hero?.imageAlt}
        inlineEdit={inlineEdit}
        inlinePathBase="hero"
      />

      <WhyLaptopexSection content={content} inlineEdit={inlineEdit} />
      <DeferredHomeSection>
        <ProductDataSetGridSection
          dataSetSlug={datasets?.trending || "recent-added"}
          title={sections?.trending?.title || "High Performance Refurbished Laptops"}
          description={sections?.trending?.description || ""}
          limit={sections?.trending?.limit || 8}
          inlineEdit={inlineEdit}
          titleInline={{
            scope: "content",
            path: "sections.trending.title",
            modalTitle: "Edit top / high-performance section heading",
          }}
          descriptionInline={{
            scope: "content",
            path: "sections.trending.description",
            modalTitle: "Edit top / high-performance section description",
            modalRows: 6,
          }}
          dataSetInline={{
            scope: "datasets",
            path: "trending",
            modalTitle: "Select top / high-performance product data set",
          }}
          limitInline={{
            scope: "content",
            path: "sections.trending.limit",
            modalTitle: "Select top / high-performance product limit",
          }}
        />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <PriceGuaranteeSection />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <DeferredClientMount delayMs={800}>
          <LazyProductDataSetGridSection
            dataSetSlug={datasets?.premiumThreeYear || "3-year-warranty"}
            title={sections?.premiumThreeYear?.title || "Premium A++ Quality Laptops 3-Year Warranty"}
            description={sections?.premiumThreeYear?.description || ""}
            warrantyLabel="3 Year Warranty"
            limit={sections?.premiumThreeYear?.limit || 8}
            inlineEdit={inlineEdit}
            titleInline={{
              scope: "content",
              path: "sections.premiumThreeYear.title",
              modalTitle: "Edit premium 3-year section heading",
            }}
            descriptionInline={{
              scope: "content",
              path: "sections.premiumThreeYear.description",
              modalTitle: "Edit premium 3-year section description",
              modalRows: 5,
            }}
            dataSetInline={{
              scope: "datasets",
              path: "premiumThreeYear",
              modalTitle: "Select premium 3-year product data set",
            }}
            limitInline={{
              scope: "content",
              path: "sections.premiumThreeYear.limit",
              modalTitle: "Select premium 3-year product limit",
            }}
          />
        </DeferredClientMount>
      </DeferredHomeSection>
      <DeferredHomeSection>
        <CorporateBulkOfferSection />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <DeferredClientMount delayMs={1100}>
          <LazyProductDataSetGridSection
            dataSetSlug={datasets?.premiumOneYear || "1-year-warranty"}
            title={sections?.premiumOneYear?.title || "Premium A++ Quality Laptops 1-Year Warranty"}
            description={sections?.premiumOneYear?.description || ""}
            warrantyLabel="1 Year Warranty"
            limit={sections?.premiumOneYear?.limit || 8}
            inlineEdit={inlineEdit}
            titleInline={{
              scope: "content",
              path: "sections.premiumOneYear.title",
              modalTitle: "Edit premium 1-year section heading",
            }}
            descriptionInline={{
              scope: "content",
              path: "sections.premiumOneYear.description",
              modalTitle: "Edit premium 1-year section description",
              modalRows: 5,
            }}
            dataSetInline={{
              scope: "datasets",
              path: "premiumOneYear",
              modalTitle: "Select premium 1-year product data set",
            }}
            limitInline={{
              scope: "content",
              path: "sections.premiumOneYear.limit",
              modalTitle: "Select premium 1-year product limit",
            }}
          />
        </DeferredClientMount>
      </DeferredHomeSection>
      <DeferredHomeSection>
        <DeferredClientMount delayMs={1300}>
          <LazyHappyCustomersSection />
        </DeferredClientMount>
      </DeferredHomeSection>
      <DeferredHomeSection>
        <BusinessQuoteSection />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <DeferredClientMount delayMs={1500}>
          <LazyGoogleReviewsSection />
        </DeferredClientMount>
      </DeferredHomeSection>
      <DeferredHomeSection>
        <ShopByBrandPriceSection />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <MissionSection content={missionContent} inlineEdit={inlineEdit} inlinePathBase="mission" />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <QuoteFaqSection faqItems={faqItems} />
      </DeferredHomeSection>
      <DeferredHomeSection>
        <HomeBlogsSection />
      </DeferredHomeSection>
    </main>
  );
}
