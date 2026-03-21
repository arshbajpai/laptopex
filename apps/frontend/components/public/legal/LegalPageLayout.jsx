import Link from "next/link";
import TableOfContents from "@/components/public/legal/TableOfContents";
import { buildLegalPageContentModel } from "@/utils/legalPageContent";

const RELATED_POLICIES = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/shipping-policy", label: "Shipping Policy" },
  { href: "/returns-exchanges", label: "Returns & Exchanges" },
  { href: "/terms-conditions", label: "Terms & Conditions" },
];

function toDateText(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function LegalPageLayout({
  title = "Policy",
  slug = "",
  description = "",
  contentHtml = "",
  updatedAt = "",
}) {
  const model = buildLegalPageContentModel({ contentHtml });
  const lastUpdated = toDateText(updatedAt) || toDateText(new Date().toISOString());
  const relatedPolicies = RELATED_POLICIES.filter((item) => item.href !== `/${slug}`);

  return (
    <main className="legal-page-root bg-[#f8f9fb] px-4 pb-16 pt-[calc(64px+1.5rem)] md:pt-[calc(64px+2rem)]">
      <div className="mx-auto max-w-[1200px]">
        <header className="mx-auto max-w-[900px] text-center">
          <h1 className="legal-page-title text-slate-900">{title}</h1>
          <p className="mt-2 text-sm text-slate-500">Last updated: {lastUpdated}</p>
          {description ? <p className="mx-auto mt-3 max-w-3xl text-sm leading-7 text-slate-600">{description}</p> : null}
        </header>

        <section className="mt-8 grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <TableOfContents items={model.toc} />

          <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-10">
            {model.html ? (
              <div
                className="legal-content"
                dangerouslySetInnerHTML={{ __html: model.html }}
              />
            ) : (
              <p className="text-sm text-slate-600">Policy content is currently unavailable.</p>
            )}

            <div className="mt-10 border-t border-slate-200 pt-6">
              <h2 className="text-base font-semibold text-slate-900">Related policies</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {relatedPolicies.map((policy) => (
                  <Link
                    key={policy.href}
                    href={policy.href}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    {policy.label}
                  </Link>
                ))}
              </div>
            </div>
          </article>
        </section>
      </div>

      <Link
        href="/contact"
        className="fixed bottom-6 right-4 z-[70] inline-flex items-center rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-slate-800 md:right-6"
      >
        Need Help?
      </Link>
    </main>
  );
}

