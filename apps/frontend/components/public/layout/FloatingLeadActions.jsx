"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import FaIcon from "@/components/shared/FaIcon";

const MOBILE_STICKY_BLOCKER_SELECTOR = "[data-laptopex-mobile-sticky-blocker='1']";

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
  const [hideMobileSticky, setHideMobileSticky] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return undefined;
    }

    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const blockers = Array.from(document.querySelectorAll(MOBILE_STICKY_BLOCKER_SELECTOR));

    if (blockers.length === 0) {
      setHideMobileSticky(false);
      return undefined;
    }

    const visibilityMap = new Map();

    const syncVisibility = () => {
      if (!mediaQuery.matches) {
        setHideMobileSticky(false);
        return;
      }
      setHideMobileSticky(Array.from(visibilityMap.values()).some(Boolean));
    };

    const updateFromRects = () => {
      blockers.forEach((blocker) => {
        const rect = blocker.getBoundingClientRect();
        visibilityMap.set(blocker, rect.bottom > 0 && rect.top < window.innerHeight);
      });
      syncVisibility();
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visibilityMap.set(entry.target, entry.isIntersecting && entry.intersectionRatio > 0);
        });
        syncVisibility();
      },
      {
        threshold: [0, 0.01],
      },
    );

    blockers.forEach((blocker) => {
      visibilityMap.set(blocker, false);
      observer.observe(blocker);
    });

    const handleViewportChange = () => {
      updateFromRects();
    };

    updateFromRects();
    window.addEventListener("resize", handleViewportChange);
    mediaQuery.addEventListener("change", handleViewportChange);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", handleViewportChange);
      mediaQuery.removeEventListener("change", handleViewportChange);
    };
  }, [pathname]);

  if (shouldHideForPath(pathname)) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-6 right-4 z-[90] hidden flex-col gap-2 md:flex">
        <a
          href="https://wa.me/918826297962?text=Hi%20LaptopEx"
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

      <div
        className={`fixed inset-x-0 bottom-0 z-[90] border-t border-slate-800 transition-all duration-300 md:hidden ${
          hideMobileSticky
            ? "pointer-events-none translate-y-full opacity-0"
            : "translate-y-0 opacity-100"
        }`}
      >
        <div className="grid grid-cols-2">
          <a
            href="https://wa.me/918826297962?text=Hi%20LaptopEx"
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
