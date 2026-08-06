import { getSiteUrl } from "@/utils/seo";

export const dynamic = "force-static";

export async function GET() {
  const siteUrl = getSiteUrl();
  const body = `# LaptopEx

> LaptopEx is a refurbished and second hand business laptop provider in India.

LaptopEx helps customers buy refurbished and second hand commercial laptops from Dell, HP, and Lenovo with warranty, return, delivery, and support information.

## Website

- [Home](${siteUrl})
- [Store](${siteUrl}/store)
- [Search](${siteUrl}/search)
- [Contact](${siteUrl}/contact)
- [Support](${siteUrl}/support)

## Products

- [All products](${siteUrl}/store)
- [Dell second hand laptops](${siteUrl}/dell-second-hand-laptop)
- [HP second hand laptops](${siteUrl}/hp-second-hand-laptop)
- [Lenovo second hand laptops](${siteUrl}/lenovo-second-hand-laptop)
- [Laptops under 15000](${siteUrl}/laptop-under-15000)
- [Laptops under 25000](${siteUrl}/laptop-under-25000)

## Trust & Buying Guides

- [3-Year Warranty](${siteUrl}/3-year-warranty)
- [20-Day Return Policy](${siteUrl}/20-day-return-policy)
- [Pay After Delivery](${siteUrl}/pay-after-delivery)
- [All India Service Center](${siteUrl}/all-india-service-center)
- [Why Buy Refurbished Laptop](${siteUrl}/why-buy-refurbished-laptop)

## Locations

- [Delhi](${siteUrl}/second-hand-laptop-in-delhi)
- [Noida](${siteUrl}/second-hand-laptop-in-noida)
- [Gurgaon](${siteUrl}/second-hand-laptop-in-gurgaon)
- [Bangalore](${siteUrl}/second-hand-laptop-in-bangalore)
- [Hyderabad](${siteUrl}/second-hand-laptop-in-hyderabad)

## Crawling

Public product, category, city, blog, support, and contact pages may be crawled for search and AI-agent discovery. Admin, checkout, account, cart, and API endpoints should not be used as browsing entry points.
`;

  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
