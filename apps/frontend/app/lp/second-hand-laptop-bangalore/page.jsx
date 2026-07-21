import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import BangaloreHeroSlider from "@/components/public/lp/BangaloreHeroSlider";
import BangaloreTrustSection from "@/components/public/lp/BangaloreTrustSection";
import BangaloreHowItWorksSection from "@/components/public/lp/BangaloreHowItWorksSection";
import BangaloreStoreSection from "@/components/public/lp/BangaloreStoreSection";
import BangaloreHappyCustomersSection from "@/components/public/lp/BangaloreHappyCustomersSection";
import BangalorePriceGuaranteeSection from "@/components/public/lp/BangalorePriceGuaranteeSection";
import BangaloreBuyerChecklistSection from "@/components/public/lp/BangaloreBuyerChecklistSection";
import BangaloreLocalContextSection from "@/components/public/lp/BangaloreLocalContextSection";
import BangaloreBrandsSection from "@/components/public/lp/BangaloreBrandsSection";
import BangaloreFaqSection from "@/components/public/lp/BangaloreFaqSection";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import { resolveCanonicalUrl } from "@/utils/seo";

const LP_PATHNAME = "/lp/second-hand-laptop-bangalore";
const PHONE_DISPLAY = "+91 73031 34098";
const PHONE_TEL_HREF = "tel:+917303134098";
const WHATSAPP_HREF =
  "https://wa.me/917303134098?text=Hi%20LaptopEx%2C%20I%20want%20to%20buy%20a%20second%20hand%20laptop%20in%20Bangalore.";

export const metadata = {
  title: "Refurbished & Second Hand Laptops in Bangalore | 3-Year Warranty – LaptopEx",
  description:
    "Buy certified refurbished laptops in Bangalore with a 3-year warranty, 20-day return & pay-after-delivery. HSR Layout store, same-day delivery available.",
  alternates: {
    canonical: resolveCanonicalUrl({ pathname: LP_PATHNAME }),
  },
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Refurbished & Second Hand Laptops in Bangalore | 3-Year Warranty – LaptopEx",
    description:
      "Buy certified refurbished laptops in Bangalore with a 3-year warranty, 20-day return & pay-after-delivery. HSR Layout store, same-day delivery available.",
    url: resolveCanonicalUrl({ pathname: LP_PATHNAME }),
    type: "website",
  },
};

export default function SecondHandLaptopBangaloreLandingPage() {
  return (
    <>
      <WebsiteHeader />

      <main className="bg-white pb-16">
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

          <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-col items-start gap-6 md:flex-row md:flex-wrap md:gap-8 lg:gap-11">
            <div className="order-2 min-w-0 flex-1 md:order-1 md:min-w-[300px]">
              <h1 className="max-w-[720px] text-[26px] font-extrabold leading-[32px] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[42px] md:leading-[44px] lg:text-[46px] lg:leading-[48px]">
                Buy Refurbished &amp; Second Hand Laptops
                <br />
                <span className="text-[#d4a129]">in Bangalore</span>
                <span className="mt-1.5 block text-[18px] font-bold leading-[25px] text-white/90 md:text-[26px] md:leading-[32px]">
                  — 3-Year On-Site Warranty
                </span>
              </h1>

              <p className="mt-4 max-w-[680px] text-[15px] font-bold leading-[1.55] text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.68)] md:text-lg">
                Premium Refurbished Laptops. Trusted Warranty. Pay After Delivery.
              </p>
              <p className="mt-3 max-w-[680px] text-sm font-medium leading-[1.65] text-white/90 [text-shadow:0_2px_12px_rgba(0,0,0,0.72)] md:text-[15px]">
                Work, study, or business — whatever you need it for, every LaptopEx laptop is professionally tested, certified, and backed by a 3-Year Warranty before it reaches you.
              </p>

              <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#d4a129]/35 bg-[#d4a129]/[0.13] px-4 py-2 text-xs font-bold text-[#f2c84a]">
                <span aria-hidden="true">★</span>
                4.9/5 Google Rating &nbsp;&middot;&nbsp; 20,000+ Happy Customers Across India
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
          <BangaloreTrustSection />
        </div>

        <div className="mt-14 md:mt-20">
          <ProductDataSetGridSection
            dataSetSlug="high-performance"
            title="Top Trending Second Hand Laptops In Bangalore"
            description="Explore our best-selling refurbished laptops, trusted by professionals, students, businesses and startups across Bangalore. Not sure which second hand laptop in Bangalore is right for you? We've made it easy. Our collection features some of the most popular used laptops in Bangalore from leading brands like Dell, HP and Lenovo. Office work, online classes, programming, graphic design, everyday browsing — our collection covers most use cases, and every listing tells you exactly what it's built for. Every refurbished laptop at LaptopEx is professionally inspected, performance-tested and ready to use. Compare the specifications, pick the model that suits you, or let our team help you find the right fit."
            limit={8}
          />
          <div className="mx-auto max-w-[1100px] px-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center shadow-sm">
              <h3 className="text-xl font-extrabold text-slate-900">Can&apos;t find the right laptop?</h3>
              <p className="mx-auto mt-3 max-w-[860px] text-[15px] leading-[1.7] text-slate-600">
                Our inventory is updated regularly. Chat with our team on WhatsApp, request a quote, or visit our HSR Layout store if you&apos;d prefer — we&apos;ll help you find the right fit.
              </p>
            </div>
          </div>
        </div>

        <BangaloreHowItWorksSection />

        <div className="mt-2 md:mt-4">
          <ProductDataSetGridSection
            dataSetSlug="3-year-warranty"
            title="Premium A++ Quality Laptops — 3 Year Warranty"
            description="LaptopEx frequently offers strong deals on Dell, HP and Lenovo corporate laptops — solid savings over buying new, without giving up performance or reliability. Stock changes often, so you'll regularly find new configurations for work, study, programming, design or everyday use. If something catches your eye, it's worth deciding quickly — popular models don't stay listed for long."
            limit={8}
          />
          <div className="mx-auto grid max-w-[1100px] gap-4 px-4 sm:grid-cols-3">
            <article className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900">Exclusive Offers</h3>
              <p className="mt-2 text-sm leading-[1.65] text-slate-600">
                Save more with limited-time pricing on selected second hand laptops in Bangalore. New deals are added regularly.
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900">Premium Laptops at Better Prices</h3>
              <p className="mt-2 text-sm leading-[1.65] text-slate-600">
                Own commercial-grade laptops from Dell, HP and Lenovo for a fraction of the cost of buying new.
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900">Fresh Deals Every Week</h3>
              <p className="mt-2 text-sm leading-[1.65] text-slate-600">
                New arrivals and fresh offers added regularly, so there&apos;s always something worth checking.
              </p>
            </article>
          </div>
        </div>

        <BangaloreStoreSection />
        <BangaloreHappyCustomersSection />
        <BangalorePriceGuaranteeSection />
        <BangaloreBuyerChecklistSection />
        <BangaloreLocalContextSection />
        <BangaloreBrandsSection />
        <BangaloreFaqSection />
      </main>

      <WebsiteFooter />
    </>
  );
}
