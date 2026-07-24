import { buildAbsoluteUrl } from "@/utils/seo";

// JSON-LD for the NCR landing pages:
//  - BreadcrumbList: always.
//  - LocalBusiness: ONLY when the city has a real office (Gurgaon, Noida). Emitting
//    LocalBusiness for office-less cities would be a structured-data violation, so it
//    is gated on `content.schema.localBusiness` being present.
//
// FAQPage is intentionally NOT emitted here — the FAQ section already emits it, and
// duplicating it would create two FAQPage graphs on one page.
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
    const pageUrl = buildAbsoluteUrl(`/lp/${content.routeSlug}/`);
    graphs.push({
      "@context": "https://schema.org",
      "@type": "Store",
      "@id": `${pageUrl}#localbusiness`,
      name: lb.name,
      url: pageUrl,
      telephone: lb.telephone,
      priceRange: "₹₹",
      image: buildAbsoluteUrl(
        "/lp/second-hand-laptop-bangalore/hero-dell-latitude-waterfall-cutout.webp",
      ),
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
        opens: "10:00",
        closes: "19:00",
      },
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: "4.9",
        reviewCount: "20000",
      },
    });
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
