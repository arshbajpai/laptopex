"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getCartUpdatedEventName } from "@/utils/cartClient";
import {
  captureAttributionFromPage,
  markVisitorSessionStarted,
  sendVisitorTrackEvent,
} from "@/utils/visitorTrackingClient";

function normalizeText(value) {
  return String(value || "").trim();
}

function detectPageType(pathname) {
  const path = normalizeText(pathname || "/").toLowerCase();
  if (path.startsWith("/second-hand-laptop-in-")) {
    return "city_page_view";
  }
  if (path.startsWith("/product/")) {
    return "product_view";
  }
  if (path === "/checkout") {
    return "checkout_view";
  }
  if (path === "/cart") {
    return "cart_view";
  }
  if (path.startsWith("/store") || path.startsWith("/category/")) {
    return "category_view";
  }
  return "page_view";
}

export default function VisitorTrackingClient() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastPageStartedAtRef = useRef(Date.now());
  const lastPathRef = useRef("");
  const cartCountRef = useRef(0);
  const scrollMilestonesRef = useRef(new Set());

  useEffect(() => {
    if (pathname?.startsWith("/admin") || pathname?.startsWith("/api")) {
      return;
    }

    captureAttributionFromPage();

    if (markVisitorSessionStarted()) {
      sendVisitorTrackEvent("session_start");
      sendVisitorTrackEvent("landing_page_view", {
        pagePath: `${pathname || "/"}${searchParams?.toString() ? `?${searchParams}` : ""}`,
      });
    }
  }, [pathname, searchParams]);

  useEffect(() => {
    if (pathname?.startsWith("/admin") || pathname?.startsWith("/api")) {
      return;
    }

    const currentPath = `${pathname || "/"}${searchParams?.toString() ? `?${searchParams}` : ""}`;
    const now = Date.now();
    const previousPath = lastPathRef.current;
    const durationMs = Math.max(0, now - lastPageStartedAtRef.current);

    if (previousPath) {
      sendVisitorTrackEvent("page_exit", {
        pagePath: previousPath,
        durationMs,
      });
      sendVisitorTrackEvent("exit_page_view", {
        pagePath: previousPath,
        durationMs,
      });
    }

    lastPageStartedAtRef.current = now;
    lastPathRef.current = currentPath;
    scrollMilestonesRef.current = new Set();

    sendVisitorTrackEvent(detectPageType(pathname), {
      pagePath: currentPath,
    });

    if ((pathname || "").toLowerCase() === "/search") {
      const queryText = normalizeText(searchParams?.get?.("q") || searchParams?.get?.("search"));
      if (queryText) {
        sendVisitorTrackEvent("search_query", {
          pagePath: currentPath,
          metadata: {
            query: queryText.toLowerCase().slice(0, 200),
          },
        });
      }
    }
  }, [pathname, searchParams]);

  useEffect(() => {
    if (pathname?.startsWith("/admin") || pathname?.startsWith("/api")) {
      return;
    }

    function onScroll() {
      const fullHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (fullHeight <= 0) {
        return;
      }

      const progress = Math.round((window.scrollY / fullHeight) * 100);
      const milestones = [25, 50, 75, 100];
      milestones.forEach((milestone) => {
        if (progress >= milestone && !scrollMilestonesRef.current.has(milestone)) {
          scrollMilestonesRef.current.add(milestone);
          sendVisitorTrackEvent("scroll", {
            scrollDepth: milestone,
          });
        }
      });
    }

    function onDocumentClick(event) {
      const target = event.target?.closest?.("a,button");
      if (!target) {
        return;
      }

      const eventName = normalizeText(target.getAttribute("data-track-event"));
      const label = normalizeText(target.textContent).slice(0, 120);
      const href = normalizeText(target.getAttribute("href"));
      const inferredAction = eventName || (label ? `click:${label.toLowerCase()}` : "click");

      sendVisitorTrackEvent("click", {
        metadata: {
          action: inferredAction,
          label,
          href,
        },
      });

      if (inferredAction === "buy_now" || inferredAction === "click:buy now") {
        sendVisitorTrackEvent("buy_click", {
          metadata: {
            action: inferredAction,
            label,
            href,
          },
        });
      }
    }

    function onCartUpdated(event) {
      const nextCount = Number(event?.detail?.count) || 0;
      if (nextCount > cartCountRef.current) {
        sendVisitorTrackEvent("add_to_cart", {
          metadata: {
            count: nextCount,
          },
        });
      }
      cartCountRef.current = nextCount;
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onDocumentClick);
    window.addEventListener(getCartUpdatedEventName(), onCartUpdated);

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onDocumentClick);
      window.removeEventListener(getCartUpdatedEventName(), onCartUpdated);
    };
  }, [pathname]);

  return null;
}
