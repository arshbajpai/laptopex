import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import MyAccountClient from "@/components/public/account/MyAccountClient";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/my-account",
    fallbackTitle: "My Account | LaptopEx",
    fallbackDescription: "Manage your LaptopEx profile details.",
    globalDefaults,
  });
}

export default function MyAccountPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <MyAccountClient />
      </main>
      <WebsiteFooter />
    </>
  );
}
