"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Virtual pageviews for client-side route changes.
 *
 * gtm.js only fires its own pageview once, on the first full document load, so
 * GA4's send_page_view and the Ads remarketing pixel never see App Router
 * client-side transitions - every page after the landing page is invisible to
 * both. This pushes a "virtual_pageview" dataLayer event after each transition
 * so GTM can re-fire those tags from a Custom Event trigger.
 *
 * The first effect run is deliberately skipped: gtm.js already covers the
 * landing page, and double-counting it would inflate session counts. The ref
 * holds the last tracked path rather than a plain mounted flag so a repeated
 * effect run for the same URL (React strict mode in dev, or a new
 * searchParams object with unchanged values) cannot push a duplicate.
 */
export default function RouteChangeTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedPathRef = useRef(null);

  useEffect(() => {
    const query = searchParams?.toString() || "";
    const pagePath = `${pathname || "/"}${query ? `?${query}` : ""}`;

    if (lastTrackedPathRef.current === pagePath) {
      return;
    }

    const isInitialRender = lastTrackedPathRef.current === null;
    lastTrackedPathRef.current = pagePath;

    if (isInitialRender) {
      return;
    }

    // The tracking bootstrap never loads GTM under /admin, so a push there
    // would only grow an array nothing reads.
    if (typeof window === "undefined" || pathname?.startsWith("/admin")) {
      return;
    }

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "virtual_pageview",
      page_path: pagePath,
      page_title: typeof document !== "undefined" ? document.title : undefined,
    });
  }, [pathname, searchParams]);

  return null;
}
