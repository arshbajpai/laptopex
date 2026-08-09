import { buildAbsoluteUrl, getSiteUrl } from "@/utils/seo";

// buildAbsoluteUrl() normalises every path to a trailing slash, which corrupts a
// file URL (…/hero.webp/ 404s). Asset URLs are built directly instead.
function assetUrl(path) {
  return `${getSiteUrl()}/${String(path).replace(/^\/+/, "")}`;
}

// JSON-LD for the NCR landing pages:
//  - BreadcrumbList: always.
//  - LocalBusiness: ONLY when the city has a real office (Gurgaon, Noida). Emitting
//    LocalBusiness for office-less cities would be a structured-data violation, so it
//    is gated on `content.schema.localBusiness` being present.
//
// FAQPage is intentionally NOT emitted here — the FAQ section already emits it, and
// duplicating it would create two FAQPage graphs on one page.
//
// NO aggregateRating is emitted. The previous hardcoded 4.9 / 20000 had no
// verifiable source. Wire one in only from real, attributable review data.
export default function DelhiNcrSchema({ content }) {
  const schema = content?.schema || {};
  const graphs = [];

  const breadcrumb = Array.isArray(schema.breadcrumb) ? schema.breadcrumb : [];
  if (breadcrumb.length > 0) {
    graphs.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumb.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: buildAbsoluteUrl(crumb.item),
      })),
    });
  }

  const lb = schema.localBusiness;
  if (lb) {
    // `schemaPageUrl` lets a page that is not served from /lp/<slug>/ (e.g. the
    // indexable Noida page) key its schema to the URL it actually lives at.
    const pageUrl = buildAbsoluteUrl(content.schemaPageUrl || `/lp/${content.routeSlug}/`);
    const store = {
      "@context": "https://schema.org",
      // ElectronicsStore is the precise subtype; falls back to Store for cities
      // that have not declared one.
      "@type": lb.type || "Store",
      "@id": `${pageUrl}#localbusiness`,
      name: lb.name,
      url: pageUrl,
      telephone: lb.telephone,
      priceRange: lb.priceRange || "₹₹",
      // Was /lp/second-hand-laptop-bangalore/hero-dell-latitude-waterfall-cutout
      // on EVERY store node, including Gurgaon's — a wrong-city asset reference.
      // Now a neutral copy under /lp/shared/. (Note: /logo/laptopex-logo.webp
      // does not exist in public/, so it is not a usable fallback here; the
      // sitewide logo comes from Settings, which this component cannot read.)
      image: assetUrl("/lp/shared/hero-refurbished-business-laptop.webp"),
      address: {
        "@type": "PostalAddress",
        streetAddress: lb.streetAddress,
        addressLocality: lb.addressLocality,
        addressRegion: lb.addressRegion,
        postalCode: lb.postalCode,
        addressCountry: "IN",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: lb.latitude,
        longitude: lb.longitude,
      },
      openingHoursSpecification: {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
        // Per-store. Hardcoding 10:00–19:00 published the wrong hours for the
        // Gurgaon Experience Center, which runs 11:00–19:30.
        //
        // The fallback is a safety net only — every store in ncr-lp-content.js
        // sets its own hours. It reads 11:00–19:30 because as of 9 Aug 2026 that
        // is what all three locations run; a store that differs must set its own
        // rather than rely on this.
        opens: lb.openingHours?.opens || "11:00",
        closes: lb.openingHours?.closes || "19:30",
      },
    };

    // sameAs is only emitted when a verified Google Business Profile URL exists
    // for that exact location — never a guessed or shared link.
    if (lb.gmbUrl) {
      store.sameAs = [lb.gmbUrl];
    }
    if (Array.isArray(lb.areaServed) && lb.areaServed.length > 0) {
      store.areaServed = lb.areaServed.map((name) => ({ "@type": "City", name }));
    }

    graphs.push(store);
  }

  if (graphs.length === 0) {
    return null;
  }

  return (
    <>
      {graphs.map((graph, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
        />
      ))}
    </>
  );
}
