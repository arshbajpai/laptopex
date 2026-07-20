import Link from "next/link";
import NotFoundTracker from "@/components/public/tracking/NotFoundTracker";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import LaptopexErrorSearchForm from "@/components/public/layout/LaptopexErrorSearchForm";

const PRIMARY_ACTIONS = [
  { label: "Go to Home", href: "/", primary: true },
  { label: "Browse Store", href: "/store", primary: false },
  { label: "Read Blogs", href: "/blogs", primary: false },
];

const POPULAR_LINKS = [
  { label: "Dell Second Hand Laptop", href: "/dell-second-hand-laptop/" },
  { label: "HP Refurbished Laptop", href: "/hp-second-hand-laptop/" },
  { label: "Lenovo Business Laptop", href: "/lenovo-second-hand-laptop/" },
  { label: "Laptop Store", href: "/store" },
  { label: "Support", href: "/support" },
  { label: "Contact", href: "/contact" },
];

export default function Laptopex404Page({
  trackNotFound = false,
  code = "404",
  heading = "Page Not Found",
  subText = "The page you are looking for may have been removed, renamed, or is temporarily unavailable.",
  searchInputId = "laptopex-error-search",
}) {
  return (
    <>
      {trackNotFound ? <NotFoundTracker /> : null}
      <WebsiteHeader />
      <main className="bg-slate-50 px-4 pb-12 pt-[calc(64px+2rem)] font-['Lato',sans-serif] md:pb-16 md:pt-[calc(64px+3rem)]">
        <section className="mx-auto w-full max-w-[900px] animate-[laptopex404Fade_450ms_ease-out] rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-10">
          <header className="text-center">
            <p className="text-7xl font-black tracking-tight text-[#f6b500] md:text-8xl">{code}</p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900 md:text-4xl">{heading}</h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-600 md:text-base">
              {subText}
            </p>
          </header>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {PRIMARY_ACTIONS.map((action) => (
              <Link
                key={action.label}
                href={action.href}
                className={`rounded-lg px-6 py-3 text-sm font-semibold transition md:text-base ${
                  action.primary
                    ? "bg-[#ead585] text-slate-900 hover:bg-[#dbc56f]"
                    : "border border-slate-300 text-slate-700 hover:border-[#ead585] hover:bg-[#ead585]/25"
                }`}
              >
                {action.label}
              </Link>
            ))}
          </div>

          <LaptopexErrorSearchForm searchInputId={searchInputId} />

          <div className="mt-8 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 md:grid-cols-3">
            {POPULAR_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 transition hover:border-[#ead585] hover:bg-[#ead585]/25 hover:text-slate-900"
              >
                {item.label}
              </Link>
            ))}
          </div>

          <aside className="mt-8 rounded-xl border border-[#ead585] bg-[#ead585]/30 p-5">
            <h2 className="text-lg font-semibold text-slate-900">Need help finding a laptop?</h2>
            <p className="mt-2 text-sm text-slate-700 md:text-base">
              Call:{" "}
              <a href="tel:+917303134098" className="font-semibold text-slate-900 underline-offset-2 hover:underline">
                +91-7303134098
              </a>
            </p>
            <p className="mt-1 text-sm text-slate-700 md:text-base">
              Email:{" "}
              <a
                href="mailto:support@laptopex.com"
                className="font-semibold text-slate-900 underline-offset-2 hover:underline"
              >
                support@laptopex.com
              </a>
            </p>
          </aside>
        </section>

        <style>{`
          @keyframes laptopex404Fade {
            from {
              opacity: 0;
              transform: translateY(10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}</style>
      </main>
      <WebsiteFooter />
    </>
  );
}
