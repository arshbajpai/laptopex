import { headers, cookies } from "next/headers";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import NcrCityLandingTemplate from "@/components/public/lp/NcrCityLandingTemplate";
import NcrLocationSwitcher from "@/components/public/lp/NcrLocationSwitcher";
import { getRequestIp } from "@/utils/requestIp";
import { lookupCityFromIp } from "@/utils/geoIpServer";
import { resolveNcrCityVariant } from "@/utils/ncrCityResolver";
import { resolveNcrCityContent, NCR_CITY_KEYS } from "@/config/ncr-lp-content";
import { resolveCanonicalUrl } from "@/utils/seo";

// Geo-detecting fallback for generic NCR keywords (no city signal in the ad group).
// Detects the nearest NCR city SERVER-SIDE and renders that variant with no layout
// shift. Per-request (force-dynamic) so a CDN can never serve one visitor's city to
// the next; the deterministic /[city] variants below are the cacheable half.
export const dynamic = "force-dynamic";

const NEUTRAL = resolveNcrCityContent("delhi-ncr");
const NEUTRAL_CANONICAL = resolveCanonicalUrl({ pathname: NEUTRAL.canonicalPath });

export const metadata = {
  title: NEUTRAL.metaTitle,
  description: NEUTRAL.metaDescription,
  alternates: { canonical: NEUTRAL_CANONICAL },
  robots: { index: false, follow: true },
  openGraph: {
    title: NEUTRAL.metaTitle,
    description: NEUTRAL.metaDescription,
    url: NEUTRAL_CANONICAL,
    type: "website",
  },
};

async function detectCityKey(searchParams) {
  // 1. Manual override wins (keeps the "Change location" control cache-safe).
  const override = String(searchParams?.city || "").toLowerCase();
  if (NCR_CITY_KEYS.includes(override)) {
    return override;
  }

  // 2. A returning visitor's resolved city cookie (written client-side earlier).
  const cookieStore = cookies();
  const cookieCity = cookieStore.get("city")?.value;
  if (cookieCity) {
    const fromCookie = resolveNcrCityVariant({
      city: cookieCity,
      state: cookieStore.get("state")?.value,
      postal: cookieStore.get("pincode")?.value,
    });
    if (fromCookie) {
      return fromCookie;
    }
  }

  // 3. Server-side IP lookup.
  try {
    const ip = getRequestIp({ headers: headers() });
    const location = await lookupCityFromIp(ip);
    if (location) {
      const resolved = resolveNcrCityVariant(location);
      if (resolved) {
        return resolved;
      }
    }
  } catch {
    // Any failure → neutral hub.
  }

  return null;
}

export default async function DelhiNcrGeoLandingPage({ searchParams }) {
  const cityKey = await detectCityKey(searchParams);
  const content = resolveNcrCityContent(cityKey || "delhi-ncr");

  return (
    <>
      <WebsiteHeader />
      <NcrLocationSwitcher
        currentCityKey={cityKey || "delhi-ncr"}
        currentCityName={content.cityName}
      />
      <NcrCityLandingTemplate content={content} />
      <WebsiteFooter className="mt-0" />
    </>
  );
}
