"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  captureAttributionFromPage,
  markVisitorSessionStarted,
  sendVisitorTrackEvent,
} from "@/utils/visitorTrackingClient";

export default function VisitorTrackingClient() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (pathname?.startsWith("/admin") || pathname?.startsWith("/api")) {
      return;
    }

    captureAttributionFromPage();

    if (markVisitorSessionStarted()) {
      sendVisitorTrackEvent("landing_page_view", {
        pagePath: `${pathname || "/"}${searchParams?.toString() ? `?${searchParams}` : ""}`,
      });
    }
  }, [pathname, searchParams]);

  return null;
}
