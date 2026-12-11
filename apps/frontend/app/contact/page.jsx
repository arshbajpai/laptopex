import Link from "next/link";
import SectionHeading from "@/components/public/common/SectionHeading";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import ContactFormClient from "@/components/public/contact/ContactFormClient";
import { resolveCanonicalUrl } from "@/utils/seo";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";
import { generateContactSchema } from "@/utils/contactStructuredData";
import { fetchFromApi } from "@/utils/serverApi";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";

const OFFICE_BLOCKS = [
  {
    title: "Head Office",
    address:
      "LaptopEx, Ground Floor, Office No. 1, D-29, Sector 3, Noida, UP 201301",
  },
  {
    title: "Bangalore Office",
    address:
      "Basement, First Office, 78, 14th Main Rd, sector 6, HSR layout, Bengaluru, Karnataka, 560102",
  },
  {
    title: "Gurgaon Office",
    address: "1X29 First Floor ILD Trade Center Gurgaon Sector 47, 122018",
  },
];

const CITY_FALLBACK_LINKS = [
  { cityName: "Delhi", href: "/second-hand-laptop-in-delhi" },
  { cityName: "Noida", href: "/second-hand-laptop-in-noida" },
  { cityName: "Gurgaon", href: "/second-hand-laptop-in-gurgaon" },
  { cityName: "Bangalore", href: "/second-hand-laptop-in-bangalore" },
  { cityName: "Hyderabad", href: "/second-hand-laptop-in-hyderabad" },
];

export const dynamic = "force-static";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/contact",
    fallbackTitle:
      "Contact LaptopEx | Refurbished Laptops in India, Corporate & Bulk Enquiry",
    fallbackDescription:
      "Contact LaptopEx for refurbished laptops in India, second hand laptops with warranty, and corporate refurbished laptop bulk requirements.",
    globalDefaults,
  });
}

export default async function ContactPage() {
  let settings = null;
  try {
    await connectToDatabase();
    settings = await Settings.findOne({})
      .select("siteName logo socialLinks phone email footerSupportEmail address")
      .sort({ updatedAt: -1 })
      .lean();
  } catch {
    settings = null;
  }

  const cityPayload = await fetchFromApi("/api/modules/cities");
  const cityLinks =
    Array.isArray(cityPayload?.cities) && cityPayload.cities.length > 0
      ? cityPayload.cities
      : CITY_FALLBACK_LINKS;

  const canonicalUrl = resolveCanonicalUrl({ pathname: "/contact" });
  const contactSchema = generateContactSchema({
    organizationName: settings?.siteName,
    logoUrl: settings?.logo,
    socialLinks: settings?.socialLinks,
    phone: settings?.phone,
    supportEmail: settings?.footerSupportEmail || settings?.email,
    salesEmail: "sales@laptopex.com",
    pageUrl: canonicalUrl,
    postalAddress: {
      streetAddress: "Ground Floor, Office No. 1, D-29, Sector 3",
      addressLocality: "Noida",
      addressRegion: "UP",
      postalCode: "201301",
      addressCountry: "IN",
    },
  });

  return (
    <>
      <script
        id="laptopex-contact-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(contactSchema) }}
      />
      <WebsiteHeader />

      <main className="bg-[#f6f7f9] pt-[64px] text-slate-900">
        <section className="bg-white px-4 py-16">
          <div className="mx-auto max-w-[1200px]">
            <h1 className="text-3xl font-extrabold text-[#0B3C5D] md:text-5xl">Contact Us</h1>
            <p className="mt-4 max-w-4xl text-[16px] leading-8 text-slate-700">
              INDIA&apos;S FASTEST GROWING REFURBISHED COMPANY - Laptopex stands as India&apos;s premier
              online marketplace specializing in refurbished laptops.
            </p>
          </div>
        </section>

        <section className="bg-[#f3f5f7] px-4 py-16">
          <div className="mx-auto grid max-w-[1200px] gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            <ContactFormClient formKey="contact-page-form" />

            <div className="space-y-5">
              <article className="rounded-xl bg-white p-6 shadow-sm">
                <h2 className="text-2xl font-bold text-[#0B3C5D]">Contact Details</h2>
                <div className="mt-4 space-y-3 text-[16px] text-slate-700">
                  <p>
                    <span className="font-semibold text-slate-900">Phone</span>
                    <br />
                    <a href="tel:+917303134098" className="hover:text-[#0B3C5D]">
                      +91 73031 34098
                    </a>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-900">Email</span>
                    <br />
                    <a href="mailto:hello@laptopex.com" className="hover:text-[#0B3C5D]">
                      hello@laptopex.com
                    </a>
                  </p>
                </div>
              </article>

              <article className="rounded-xl bg-white p-6 shadow-sm">
                <h2 className="text-2xl font-bold text-[#0B3C5D]">Our Offices</h2>
                <div className="mt-4 space-y-4">
                  {OFFICE_BLOCKS.map((office) => (
                    <div key={office.title}>
                      <h3 className="text-[17px] font-semibold text-slate-900">{office.title}</h3>
                      <p className="mt-1 text-[15px] leading-7 text-slate-700">{office.address}</p>
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="bg-[#f3f3f3] px-4 py-10">
          <div className="mx-auto max-w-[1200px]">
            <SectionHeading
              title="Our Refurbished Laptops Channel Partners In India"
              titleClassName="text-[26px] font-bold leading-tight text-black md:text-[30px]"
            />
            <p className="mx-auto mt-4 max-w-[1000px] text-center text-[16px] leading-[1.75] text-[#555]">
              LaptopEx lists more than 90 service partners across India. Contact support with your
              invoice, model number, PIN code and a description of the issue so the team can direct
              your request.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {cityLinks.map((item, index) => {
                const href = item?.href || "#";
                const cityName = item?.cityName || item?.label || `City ${index + 1}`;
                return (
                  <Link
                    key={`${href}-${cityName}-${index + 1}`}
                    href={href}
                    className="inline-flex h-10 items-center justify-center rounded bg-black px-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#F5A623] hover:text-black"
                  >
                    {cityName}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <WebsiteFooter />
    </>
  );
}
