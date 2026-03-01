import CategoryPage from "@/components/public/CategoryPage";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Store | LaptopEx",
  description:
    "Browse the complete LaptopEx store collection of refurbished and second hand laptops with warranty.",
};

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
