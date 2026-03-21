import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { buildMetadataWithGlobalSeo, getGlobalSeoDefaults } from "@/utils/globalSeo";

export async function generateMetadata() {
  const globalDefaults = await getGlobalSeoDefaults();
  return buildMetadataWithGlobalSeo({
    pathname: "/warranty",
    fallbackTitle: "Warranty | LaptopEx",
    fallbackDescription: "LaptopEx warranty and support coverage details.",
    globalDefaults,
  });
}

export default function WarrantyPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Warranty</h1>
          <p className="mt-3 text-sm text-slate-700">
            LaptopEx products include warranty support as per the selected product plan.
            For claim support, keep your order number ready and contact our team.
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-700">
            <li>3 Year Warranty on selected refurbished laptops</li>
            <li>20 Days Return and Replacement policy</li>
            <li>All India service support network</li>
          </ul>
        </section>
      </main>
      <WebsiteFooter />
    </>
  );
}
