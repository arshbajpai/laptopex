import CategoryPage from "@/components/public/CategoryPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/store",
    fallbackTitle: "Store | LaptopEx",
    fallbackDescription:
      "Browse the complete LaptopEx store collection of refurbished and second hand laptops with warranty.",
    globalDefaults,
  });
}

export default function StorePage({ searchParams }) {
  return (
    <>
      <WebsiteHeader />
      <CategoryPage
        category={null}
        slug=""
        basePath="/store"
        searchParams={searchParams}
        titleOverride="LaptopEx Store"
        descriptionOverride="Browse all available refurbished and second hand business laptops with dynamic filters for brand, processor, RAM, storage, and price."
      />
      <WebsiteFooter />
    </>
  );
}
