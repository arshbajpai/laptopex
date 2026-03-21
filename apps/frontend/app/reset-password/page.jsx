import { Suspense } from "react";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import ResetPasswordClient from "@/components/public/auth/ResetPasswordClient";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/reset-password",
    fallbackTitle: "Reset Password | LaptopEx",
    fallbackDescription: "Reset your LaptopEx account password.",
    globalDefaults,
  });
}

export default function ResetPasswordPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <Suspense fallback={<p className="text-sm text-slate-600">Loading...</p>}>
          <ResetPasswordClient />
        </Suspense>
      </main>
      <WebsiteFooter />
    </>
  );
}
