"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getCartUpdatedEventName } from "@/utils/cartClient";
import { ensureRfidCookie } from "@/utils/rfidClient";
import {
  registerTrackingUnloadHandlers,
  trackWebsiteEvent,
} from "@/utils/eventTrackerClient";

function normalizeText(value) {
  return String(value || "").trim();
}

function inferPageEvent(pathname) {
  const path = normalizeText(pathname || "/").toLowerCase();
  if (path.startsWith("/second-hand-laptop-in-")) {
    return "city_page_view";
  }
  if (path.startsWith("/product/")) {
    return "product_view";
  }
  if (path.startsWith("/product-category/") || path.startsWith("/store")) {
    return "category_view";
  }
  if (path === "/cart") {
    return "cart_view";
  }
  if (path === "/checkout") {
    return "checkout_view";
  }
  return "pageview";
}

export default function QueueEventTrackingClient() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const scrollMilestonesRef = useRef(new Set());
  const lastPathRef = useRef("");
  const lastStartedAtRef = useRef(Date.now());

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/api")) {
      return;
    }
    ensureRfidCookie();
    return registerTrackingUnloadHandlers();
  }, [pathname]);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/api")) {
      return;
    }

    const currentPath = `${pathname}${searchParams?.toString() ? `?${searchParams.toString()}` : ""}`;
    const now = Date.now();
    const previousPath = lastPathRef.current;

    if (previousPath) {
      trackWebsiteEvent("page_exit", {
        pagePath: previousPath,
        durationMs: Math.max(0, now - lastStartedAtRef.current),
      });
    }

    lastPathRef.current = currentPath;
    lastStartedAtRef.current = now;
    scrollMilestonesRef.current = new Set();

    trackWebsiteEvent(inferPageEvent(pathname), {
      pagePath: currentPath,
    });

    if ((pathname || "").toLowerCase() === "/search") {
      const queryText = normalizeText(searchParams?.get?.("q") || searchParams?.get?.("search"));
      if (queryText) {
        trackWebsiteEvent("search_query", {
          pagePath: currentPath,
          metadata: {
            query: queryText.toLowerCase().slice(0, 200),
          },
        });
      }
    }
  }, [pathname, searchParams]);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/api")) {
      return;
    }

    function onClick(event) {
      const target = event.target?.closest?.("a,button");
      if (!target) {
        return;
      }
      const label = normalizeText(target.textContent).slice(0, 140);
      const href = normalizeText(target.getAttribute("href"));
      trackWebsiteEvent("click", {
        metadata: {
          label,
          href,
        },
      });

      const action = normalizeText(target.getAttribute("data-track-event")).toLowerCase();
      if (action === "buy_now" || label.toLowerCase() === "buy now") {
        trackWebsiteEvent("buy_click", {
          metadata: {
            action: action || "click:buy now",
            label,
            href,
          },
        });
      }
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
          trackWebsiteEvent("scroll", {
            metadata: {
              scrollDepth: milestone,
            },
          });
        }
      });
    }

    function onCartUpdated(event) {
      const nextCount = Number(event?.detail?.count || 0);
      if (nextCount <= 0) {
        return;
      }
      trackWebsiteEvent("add_to_cart", {
        metadata: {
          cartCount: nextCount,
        },
      });
    }

    document.addEventListener("click", onClick);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener(getCartUpdatedEventName(), onCartUpdated);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener(getCartUpdatedEventName(), onCartUpdated);
    };
  }, [pathname]);

  return null;
}
