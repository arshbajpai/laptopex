import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import BangaloreHeroSlider from "@/components/public/lp/BangaloreHeroSlider";
import TrustBar from "@/components/public/lp/TrustBar";
import BangaloreHowItWorksSection from "@/components/public/lp/BangaloreHowItWorksSection";
import BangaloreStoreSection from "@/components/public/lp/BangaloreStoreSection";
import BangaloreHappyCustomersSection from "@/components/public/lp/BangaloreHappyCustomersSection";
import BangalorePriceGuaranteeSection from "@/components/public/lp/BangalorePriceGuaranteeSection";
import BangaloreBuyerChecklistSection from "@/components/public/lp/BangaloreBuyerChecklistSection";
import BangaloreLocalContextSection from "@/components/public/lp/BangaloreLocalContextSection";
import BangaloreBrandsSection from "@/components/public/lp/BangaloreBrandsSection";
import BangaloreFaqSection from "@/components/public/lp/BangaloreFaqSection";
import OtherLocationsBanner from "@/components/public/lp/OtherLocationsBanner";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import { resolveCanonicalUrl } from "@/utils/seo";

const PHONE_DISPLAY = "+91 73031 34098";
const PHONE_TEL_HREF = "tel:+917303134098";
const WHATSAPP_HREF =
  "https://wa.me/917303134098?text=Hi%20LaptopEx%2C%20I%20want%20to%20buy%20a%20second%20hand%20laptop%20in%20Bangalore.";

export const metadata = {
  title: "Refurbished & Second Hand Laptops in Bangalore | 3-Year Warranty – LaptopEx",
  description:
    "Buy certified refurbished laptops in Bangalore with a 3-year warranty, 20-day return & pay-after-delivery. HSR Layout store, same-day delivery available.",
  alternates: {
    canonical: resolveCanonicalUrl({ pathname: "/second-hand-laptop-in-bangalore" }),
  },
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Refurbished & Second Hand Laptops in Bangalore | 3-Year Warranty – LaptopEx",
    description:
      "Buy certified refurbished laptops in Bangalore with a 3-year warranty, 20-day return & pay-after-delivery. HSR Layout store, same-day delivery available.",
    url: resolveCanonicalUrl({ pathname: "/second-hand-laptop-in-bangalore" }),
    type: "website",
  },
};

export default function SecondHandLaptopBangaloreLandingPage() {
  return (
    <>
      <WebsiteHeader />

      <main className="bg-white">
        <section
          className="relative flex min-h-[620px] items-center overflow-hidden bg-[#0a0f19] px-4 pb-8 pt-[82px] md:py-[56px] lg:py-[64px]"
          style={{
            backgroundImage:
              "linear-gradient(90deg, rgba(8,15,25,0.76) 0%, rgba(12,22,35,0.48) 48%, rgba(8,15,25,0.72) 100%), linear-gradient(180deg, rgba(6,12,22,0.16) 0%, rgba(6,12,22,0.42) 100%), url(/lp/second-hand-laptop-bangalore/hero-bangalore-skyline.webp)",
            backgroundSize: "cover",
            backgroundPosition: "center bottom",
            backgroundRepeat: "no-repeat",
          }}
        >
          <div className="pointer-events-none absolute -right-20 -top-36 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(45,138,62,0.13)_0%,transparent_65%)]" />
          <div className="pointer-events-none absolute -left-0 -bottom-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(212,161,41,0.08)_0%,transparent_65%)]" />

          <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-start gap-6 md:flex-row md:flex-wrap md:items-center md:gap-8 lg:gap-11">
            <div className="order-2 min-w-0 flex-1 md:order-1 md:min-w-[300px]">
              <h1 className="max-w-[720px] text-[26px] font-extrabold leading-[32px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[42px] md:leading-[44px] lg:text-[46px] lg:leading-[48px]">
                Buy Refurbished &amp; Second Hand Laptops
                <br />
                <span className="text-[#d4a129]">in Bangalore</span>
                <span className="mt-1.5 block text-[18px] font-bold leading-[25px] text-white/90 md:text-[26px] md:leading-[32px]">
                  — 3-Year On-Site Warranty
                </span>
              </h1>

              {/* No rating claim here: there is no Bangalore Google Business
                  Profile to source one from, so the previous "4.9/5 Google
                  Rating · 20,000+ Happy Customers" line had nothing behind it.
                  Replaced with claims that are verifiable on our own paperwork. */}
              <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#d4a129]/35 bg-[#d4a129]/[0.13] px-4 py-2 text-xs font-bold text-[#f2c84a]">
                ISO 9001:2015 Certified &nbsp;&middot;&nbsp; 3-Year On-Site Warranty
                &nbsp;&middot;&nbsp; 20-Day Return
              </div>

              <div className="mt-7 grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap sm:gap-3.5">
                <a
                  href={WHATSAPP_HREF}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#25d366] px-3 text-[13px] font-bold text-white shadow-[0_6px_20px_rgba(37,211,102,0.35)] transition hover:brightness-105 sm:h-14 sm:gap-2.5 sm:rounded-[10px] sm:px-6 sm:text-base"
                >
                  <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-lg" aria-hidden="true" />
                  Chat on WhatsApp
                </a>
                <a
                  href="#"
                  data-laptopex-enquiry-trigger="1"
                  className="inline-flex h-11 items-center justify-center rounded-[8px] border-2 border-white/35 bg-white/[0.07] px-3 text-[13px] font-semibold text-white transition hover:bg-white/[0.14] sm:h-14 sm:rounded-[10px] sm:px-6 sm:text-base"
                >
                  Get Free Quote
                </a>
              </div>

              <p className="mt-3 text-xs text-white/50">
                Or call us directly at{" "}
                <a href={PHONE_TEL_HREF} className="font-semibold text-white/80 underline">
                  {PHONE_DISPLAY}
                </a>
              </p>
            </div>

            <div className="order-1 flex w-full min-w-0 flex-none justify-center md:order-2 md:min-w-[300px] md:flex-[0_0_560px] lg:justify-end">
              <BangaloreHeroSlider />
            </div>
          </div>
        </section>

        <div className="mt-0">
          <TrustBar />
        </div>

        <OtherLocationsBanner currentCity="bangalore" />

        <ProductDataSetGridSection
          dataSetSlug="high-performance"
          title="Top Trending Second Hand Laptops In Bangalore"
          limit={8}
        />

        <BangaloreHowItWorksSection />

        <div className="mt-0 md:mt-2">
          <ProductDataSetGridSection
            dataSetSlug="3-year-warranty"
            title="Premium A++ Quality Laptops — 3 Year Warranty"
            description="LaptopEx frequently offers strong deals on Dell, HP and Lenovo corporate laptops — solid savings over buying new, without giving up performance or reliability. Stock changes often, so you'll regularly find new configurations for work, study, programming, design or everyday use. If something catches your eye, it's worth deciding quickly — popular models don't stay listed for long."
            limit={8}
          />
        </div>

        <BangaloreStoreSection />
        <BangaloreHappyCustomersSection />
        <BangalorePriceGuaranteeSection />
        <BangaloreBuyerChecklistSection />
        <BangaloreLocalContextSection />
        <BangaloreBrandsSection />
        <BangaloreFaqSection />
      </main>

      <WebsiteFooter className="mt-0" />
    </>
  );
}
