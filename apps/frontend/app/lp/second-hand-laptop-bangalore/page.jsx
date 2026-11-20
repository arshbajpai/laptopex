import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import BangaloreHeroSlider from "@/components/public/lp/BangaloreHeroSlider";
import LpTrustStrip from "@/components/public/lp/LpTrustStrip";
import LpUspCards from "@/components/public/lp/LpUspCards";
import LpBusinessBenefits from "@/components/public/lp/LpBusinessBenefits";
import LpSourcingStory from "@/components/public/lp/LpSourcingStory";
import LpMidCta from "@/components/public/lp/LpMidCta";
import BangaloreHowItWorksSection from "@/components/public/lp/BangaloreHowItWorksSection";
import BangaloreStoreSection from "@/components/public/lp/BangaloreStoreSection";
import BangaloreHappyCustomersSection from "@/components/public/lp/BangaloreHappyCustomersSection";
import BangaloreBuyerChecklistSection from "@/components/public/lp/BangaloreBuyerChecklistSection";
import BangaloreLocalContextSection from "@/components/public/lp/BangaloreLocalContextSection";
import BangaloreBrandsSection from "@/components/public/lp/BangaloreBrandsSection";
import BangaloreFaqSection from "@/components/public/lp/BangaloreFaqSection";
import OtherLocationsBanner from "@/components/public/lp/OtherLocationsBanner";
import ProductDataSetGridSection from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
// The module is named for the NCR pages, but these four claims are sitewide, not
// regional — ISO, the 90+ partner network, the customer count and pay-after-
// delivery all hold in Bangalore too. Imported rather than copied so the numbers
// can never drift between the two paid heroes.
import { TRUST_STRIP } from "@/config/ncr-lp-content";
import { resolveCanonicalUrl } from "@/utils/seo";

const PHONE_DISPLAY = "+91 73031 34098";
const PHONE_TEL_HREF = "tel:+917303134098";
const WHATSAPP_HREF =
  "https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20want%20to%20buy%20a%20second%20hand%20laptop%20in%20Bangalore.";

// The same three hero badges the NCR landing pages carry, in the same order, so
// the two paid heroes state the identical promises. ISO 9001:2015 is not one of
// them here either — it is the first item in the trust strip immediately below,
// and the certificate itself is linked from the sitewide footer.
const HERO_BADGES = [
  "3-Year On-Site Warranty",
  "20-Day Return, No Questions",
  "Pay After You Check It",
];

// S3 — the four promises, in the NCR pages' wording with Bangalore named where
// the city belongs. This section replaced TrustBar ("Why Bangalore Trusts
// LaptopEx"), which stated the same four things one section further down; the
// ISO certificate that lived in TrustBar is still linked from the sitewide
// footer.
// `showLinks: false` for the same reason the Delhi NCR page turns them off: on a
// paid landing page every outbound link is an exit, and each promise is stated in
// full on the card, so nothing is lost by not linking out.
const USP_CONTENT = {
  eyebrow: "Why It's Safe To Buy From Us",
  heading: "Four Reasons Buyers Trust LaptopEx",
  intro: "Refurbished laptops at low prices — real promises, clearly explained.",
  showLinks: false,
  cards: [
    {
      icon: "fa-award",
      title: "3-Year On-Site Warranty",
      text: "On-site means our engineer comes to you — you never have to pack or ship the laptop. The warranty is honoured across Bangalore and through our 90+ partner network nationwide.",
    },
    {
      icon: "fa-retweet",
      title: "20-Day Return & Replacement",
      text: "Changed your mind? Return or replace within 20 days, no questions asked. We arrange the pickup and process the refund once the laptop reaches us — nothing to argue about.",
    },
    {
      icon: "fa-hand-holding-dollar",
      title: "Pay After Delivery",
      text: "Our executive brings the laptop to you. You test performance, battery, screen and ports yourself, then pay only if you're satisfied. Not for you? Hand it straight back — no charge.",
    },
    {
      icon: "fa-location-dot",
      title: "All-India Service Network",
      text: "90+ authorised service partners across the country. If you relocate for work, your warranty and support follow you — support is never far from wherever you land.",
    },
  ],
};

// Lead source stamped on anything submitted through the mid-page form. It is what
// separates these leads from every other form on the site in the CRM, so it must
// stay unique to this page.
const LEAD_FORM_SOURCE = "bangalore-lp";

// S5b — answers the objection the guarantees create: how can a used laptop carry
// a 3-year warranty? Same section the Delhi NCR page runs.
const SOURCING = {
  eyebrow: "Our Sourcing Process",
  heading: "Why we can promise 3-year warranty and 20-day return",
  subheading:
    "We don't buy faulty laptops from the open market and repair them. We import quality from the source.",
  cards: [
    {
      icon: "fa-plane-departure",
      title: "Sourced from US and UK",
      text: "Genuine corporate laptops, imported directly",
    },
    {
      icon: "fa-clipboard-check",
      title: "Multi-stage inspection",
      text: "Every unit tested at multiple checkpoints",
    },
    {
      icon: "fa-award",
      title: "Premium units only",
      text: "Only the best pass through to you",
    },
  ],
  statement:
    "Unlike others, we don't buy laptops from the open market and repair them to sell. We buy directly from corporates in the US and UK — genuine units, not patched-up ones.",
  statsEyebrow: "What We've Achieved",
  // The NCR page's third stat is "4.6 Google reviews", which is its Noida
  // Business Profile figure. It is NOT carried over: there is no Bangalore
  // profile, so on this page that number would read as a Bangalore rating with
  // nothing behind it — the same reason the hero states no rating. "90+ service
  // partners" takes the slot; it is the sitewide figure the trust strip already
  // quotes.
  // VERIFY-WITH-BUSINESS: "500+ Corporate clients" is a claim with nothing else
  // on the site behind it, carried over from the NCR page as-is.
  stats: [
    { value: "20,000+", label: "Happy customers" },
    { value: "500+", label: "Corporate clients" },
    { value: "90+", label: "Service partners" },
  ],
};

// S6 — mid-page CTA. `plain` backdrop, not the default near-black: the sourcing
// section directly above is slate-50, and a near-black band there would put a
// navy card on near-black straight under a tinted section.
const MID_CTA = {
  backdrop: "plain",
  heading: "Not sure which laptop you need?",
  text: "Tell us your budget and how you'll use it — our team will recommend the right refurbished laptop and bring it to your doorstep anywhere in Bangalore.",
};

// S3b — corporate perks. The free-trial card is the same offer the hero pill
// states, so the two must be changed together if it ever ends.
const BUSINESS_BENEFITS = {
  heading: "Extra Benefits for Business Buyers",
  items: [
    { title: "7-Day Free Trial", text: "Try before you commit" },
    { title: "Backup Laptop Support", text: "No downtime for your team" },
    { title: "Corporate Bulk Discounts", text: "Extra savings on volume orders" },
    { title: "24×7 Remote Support", text: "Help whenever your team needs it" },
  ],
};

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
        {/* The hero and the trust strip share one wrapper on purpose: that box is
            what the sticky strip below is measured against, so the strip rides
            the bottom of the viewport for exactly as long as any part of the
            hero is on screen and then stops. Adding a section inside this
            wrapper would extend the pinning into it. */}
        <div>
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
                {/* "2nd Hand" rather than the sitewide "Second Hand", same as the
                    Delhi NCR page: this route fronts the ad groups bidding on that
                    spelling, and the H1 is where the match matters. The long form
                    still appears throughout the body and the meta title, so both
                    variants stay covered.
                    The city label runs inline and wraps naturally instead of sitting
                    behind a hard <br>: at this size the line breaks on its own, and
                    a forced break left a short second line on a wide phone.
                    Text shadow is heavier than the NCR page's (0.72 vs 0.6) — this
                    hero sits on a photograph, not a flat panel. */}
                <h1 className="max-w-[720px] text-[24px] font-extrabold leading-[1.2] text-white [text-shadow:0_3px_18px_rgba(0,0,0,0.72)] md:text-[34px] lg:text-[40px] lg:leading-[1.12]">
                  Buy Refurbished / 2nd Hand Laptops{" "}
                  <span className="text-[#f2c84a]">in Bangalore</span>
                </h1>

                {/* Positioning line in place of the old warranty restatement. The
                    warranty is not lost — it is the first badge in the row below. */}
                <p className="mt-2.5 text-[17px] font-bold text-white/90 md:text-[22px]">
                  — Where Service Meets Satisfaction
                </p>

                <ul className="mt-6 flex flex-wrap gap-2 sm:gap-2.5">
                  {HERO_BADGES.map((badge) => (
                    <li
                      key={badge}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#ff8a00]/45 bg-[#101c2e] px-3 py-1.5 text-[12px] font-bold text-white shadow-sm sm:text-[13px]"
                    >
                      <FaIcon
                        iconClassName="fa-solid fa-circle-check"
                        className="text-[#ff8a00]"
                        aria-hidden="true"
                      />
                      {badge}
                    </li>
                  ))}
                </ul>

                {/* Gold pill. Borrows the styling the NCR pages give their Google
                    rating line but never the meaning: this is an OFFER. The rating
                    slot stays empty on Bangalore either way — there is no Bangalore
                    Google Business Profile to source a rating from, which is why the
                    old "4.9/5 Google Rating · 20,000+ Happy Customers" line is gone
                    rather than restated. */}
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <p className="inline-flex items-center gap-2 rounded-full border border-[#f2c84a]/30 bg-[#f2c84a]/[0.12] px-3.5 py-1.5 text-xs font-bold text-[#f2c84a]">
                    7 Days Free Trial for corporates in Bangalore
                  </p>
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

          {/* Thin ribbon directly under the hero: it catches the visitor at the
              moment they decide whether to keep scrolling. On a tall hero that
              moment came too late — the strip sat below the fold and was only
              found by scrolling — so from md up it is pinned to the bottom of
              the viewport instead, and releases the instant the hero is scrolled
              past. The handoff is seamless rather than a jump because the
              strip's own place in the flow IS the hero's bottom edge: when the
              wrapper's bottom reaches the fold, pinned and settled are the same
              pixels.
              Sticky, not fixed, precisely so it keeps its space in the flow —
              nothing below it moves when it pins or releases.
              Phones are left alone: there the strip is a two-row block, the
              global WhatsApp/Enquiry bar already owns the bottom 48px, and
              pinning a third thing over a 620px hero would bury the hero's own
              CTAs — the same overlap LpStickyCtaBar had to be fixed for. */}
          <div className="md:sticky md:bottom-0 md:z-30">
            <LpTrustStrip items={TRUST_STRIP} />
          </div>
        </div>

        <LpUspCards usp={USP_CONTENT} />
        <LpBusinessBenefits benefits={BUSINESS_BENEFITS} />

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
        {/* Same CTA the Delhi NCR page uses. "20K+" is the same 20,000+ figure the
            trust strip quotes, so the two do not put different numbers on one
            page. */}
        <BangaloreHappyCustomersSection
          profileCtaLabel="View 20K+ Happy Customer Instagram"
          profileCtaIcon
        />
        <LpSourcingStory sourcing={SOURCING} />
        <LpMidCta cta={MID_CTA} leadFormSource={LEAD_FORM_SOURCE} />

        {/* Took the slot the price-guarantee panel used to hold. Moved out of the
            top third on purpose: these tiles are the page's only outbound links,
            and directly under the hero they were an exit offered before the page
            had made its case. Same position the Delhi NCR page gives them. */}
        <OtherLocationsBanner currentCity="bangalore" />
        <BangaloreBuyerChecklistSection />
        <BangaloreLocalContextSection />
        <BangaloreBrandsSection />
        <BangaloreFaqSection />
      </main>

      <WebsiteFooter className="mt-0" />
    </>
  );
}
