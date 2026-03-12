import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import MyOrdersClient from "@/components/public/account/MyOrdersClient";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/my-orders",
    fallbackTitle: "My Orders | LaptopEx",
    fallbackDescription: "Track your LaptopEx orders and payment status.",
    globalDefaults,
  });
}

export default function MyOrdersPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <MyOrdersClient />
      </main>
      <WebsiteFooter />
    </>
  );
}
