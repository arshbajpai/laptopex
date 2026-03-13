"use client";

import { usePathname } from "next/navigation";
import FaIcon from "@/components/shared/FaIcon";

function shouldHideForPath(pathname) {
  const path = String(pathname || "/");
  return (
    path.startsWith("/admin") ||
    path.startsWith("/api") ||
    path.startsWith("/checkout") ||
    path.startsWith("/thank-you")
  );
}

export default function FloatingLeadActions() {
  const pathname = usePathname();
  if (shouldHideForPath(pathname)) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-6 right-4 z-[90] hidden flex-col gap-2 md:flex">
        <a
          href="https://wa.me/919999999999?text=Hi%20LaptopEx"
          data-laptopex-whatsapp-link="1"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-[#0b8f47] px-4 py-2 text-sm font-bold text-white shadow-[0_8px_24px_rgba(11,143,71,0.28)] transition hover:brightness-105"
        >
          <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-base" aria-hidden="true" />
          Chat
        </a>
        <a
          href="#"
          data-laptopex-enquiry-trigger="1"
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-900 shadow-[0_8px_24px_rgba(15,23,42,0.16)] transition hover:bg-slate-50"
        >
          <FaIcon iconClassName="fa-regular fa-comment-dots" className="text-base" aria-hidden="true" />
          Enquire
        </a>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[90] border-t border-slate-800 md:hidden">
        <div className="grid grid-cols-2">
          <a
            href="https://wa.me/919999999999?text=Hi%20LaptopEx"
            data-laptopex-whatsapp-link="1"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 bg-[#19d466] text-[21px] font-bold text-white"
          >
            <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
            <span className="text-[18px]">WhatsApp</span>
          </a>
          <a
            href="#"
            data-laptopex-enquiry-trigger="1"
            className="inline-flex h-12 items-center justify-center gap-2 bg-black text-[21px] font-bold text-white"
          >
            <FaIcon iconClassName="fa-regular fa-comment-dots" aria-hidden="true" />
            <span className="text-[18px]">Enquiry</span>
          </a>
        </div>
      </div>
    </>
  );
}
