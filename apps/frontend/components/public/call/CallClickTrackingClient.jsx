"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";

function shouldSkipPath(pathname) {
  const path = String(pathname || "/");
  return path.startsWith("/admin") || path.startsWith("/api");
}

function normalizeText(value) {
  return String(value || "").trim();
}

function isTelHref(href) {
  return /^tel:/i.test(normalizeText(href));
}

function markCallLinks() {
  if (typeof document === "undefined") {
    return;
  }

  const anchors = document.querySelectorAll("a[href]");
  anchors.forEach((anchor) => {
    if (isTelHref(anchor.getAttribute("href"))) {
      anchor.dataset.laptopexCallLink = "1";
    }
  });
}

function pushCallClickAnalyticsEvent() {
  if (typeof window === "undefined") {
    return;
  }
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: "call_click" });
}

function sendCallClickBeacon(payload) {
  const body = JSON.stringify(payload);

  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon("/api/call-click", blob)) {
      return;
    }
  }

  // Fallback for browsers without sendBeacon support - keepalive lets the
  // request survive the page navigating away to the dialer.
  fetch("/api/call-click", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

export default function CallClickTrackingClient() {
  const pathname = usePathname();
  const skip = shouldSkipPath(pathname);

  useEffect(() => {
    if (skip) {
      return;
    }
    markCallLinks();
  }, [pathname, skip]);

  useEffect(() => {
    if (skip) {
      return;
    }

    function onDocumentClick(event) {
      const anchor = event.target?.closest?.("a[data-laptopex-call-link='1'], a[href^='tel:' i]");
      if (!anchor) {
        return;
      }

      // Intentionally no preventDefault: the tel: link's default
      // dialer-opening behavior must proceed untouched. This only fires a
      // background tracking beacon alongside it.
      const rfid = ensureRfidCookie();
      const trackingContext = getVisitorTrackingContext();

      pushCallClickAnalyticsEvent();
      sendCallClickBeacon({
        page_url: window.location.href,
        timestamp: new Date().toISOString(),
        rfid,
        tracking: trackingContext?.tracking || {},
        sessionId: trackingContext?.sessionId || "",
        location: trackingContext?.location || {},
      });
    }

    document.addEventListener("click", onDocumentClick);
    return () => {
      document.removeEventListener("click", onDocumentClick);
    };
  }, [skip]);

  return null;
}
