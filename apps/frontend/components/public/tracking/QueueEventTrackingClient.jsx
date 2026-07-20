"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { flushEventBatch, trackWebsiteEvent } from "@/utils/eventTrackerClient";

const LANDING_TRACKED_MARKER = "lapx_landing_tracked_v1";

function shouldTrackLandingPage() {
  if (typeof window === "undefined") {
    return false;
  }
  if (window.sessionStorage.getItem(LANDING_TRACKED_MARKER) === "1") {
    return false;
  }
  window.sessionStorage.setItem(LANDING_TRACKED_MARKER, "1");
  return true;
}

export default function QueueEventTrackingClient() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/api")) {
      return;
    }
    if (!shouldTrackLandingPage()) {
      return;
    }
    ensureRfidCookie();
    const currentPath = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ""}`;
    trackWebsiteEvent("landing_page_view", {
      pagePath: currentPath,
    });
    flushEventBatch({ useBeacon: false });
  }, [pathname, searchParams]);

  return null;
}
