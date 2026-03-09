import Link from "next/link";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";

export const metadata = {
  title: "Support | LaptopEx",
  description: "Get support from LaptopEx for service and delivery queries.",
};

export default function SupportPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Support</h1>
          <p className="mt-3 text-sm text-slate-700">
            Need help with your order, warranty, or product details? Our support team is ready.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/contact"
              className="rounded-lg bg-[#0B3C5D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#082d45]"
            >
              Contact Support
            </Link>
            <a
              href="https://wa.me/917303134098"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              WhatsApp Support
            </a>
          </div>
        </section>
      </main>
      <WebsiteFooter />
    </>
  );
}

