import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import CustomerDashboardClient from "@/components/public/account/CustomerDashboardClient";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/customer-dashboard",
    fallbackTitle: "Customer Dashboard | LaptopEx",
    fallbackDescription: "Manage orders, tracking, support tickets, and profile details.",
    globalDefaults,
  });
}

export default function CustomerDashboardPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[1080px] px-4 pb-12 pt-24 md:pt-28">
        <CustomerDashboardClient />
      </main>
      <WebsiteFooter />
    </>
  );
}
