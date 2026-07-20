import Laptopex410GonePage from "@/components/public/layout/Laptopex410GonePage";
import {
  detectGoneProductContext,
  getGoneProductRecommendations,
  normalizeGonePath,
} from "@/utils/goneProductRecommendations";

export const dynamic = "force-dynamic";

function getSearchParamValue(searchParams, key) {
  const value = searchParams?.[key];
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0].trim() : "";
  }
  return typeof value === "string" ? value.trim() : "";
}

function resolveGonePath(searchParams) {
  return (
    getSearchParamValue(searchParams, "gonePath") ||
    getSearchParamValue(searchParams, "old_url") ||
    getSearchParamValue(searchParams, "oldUrl") ||
    ""
  );
}

export function generateMetadata({ searchParams }) {
  const context = detectGoneProductContext(resolveGonePath(searchParams));
  const productLabel =
    context?.brand?.label && context?.series?.label
      ? `${context.brand.label} ${context.series.label}`
      : context?.brand?.label || "This product";

  return {
    title: `${productLabel} is no longer available - view similar refurbished laptops | LaptopEx`,
    description:
      "This product is no longer available. Browse similar refurbished laptops, warranty options, and live deals on LaptopEx.",
    robots: {
      index: false,
      follow: true,
    },
  };
}

export default async function GoneUiPage({ searchParams }) {
  const gonePath = normalizeGonePath(resolveGonePath(searchParams));
  const recommendationData = await getGoneProductRecommendations(gonePath);

  return <Laptopex410GonePage recommendationData={recommendationData} />;
}
