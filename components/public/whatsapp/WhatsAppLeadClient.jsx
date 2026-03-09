"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";

const DEFAULT_WHATSAPP_PHONE = "919999999999";

function shouldSkipPath(pathname) {
  const path = String(pathname || "/");
  return path.startsWith("/admin") || path.startsWith("/api");
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePhone(value) {
  let digits = normalizeText(value).replace(/\D+/g, "");
  if (!digits) {
    return "";
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (!/^\d{11,15}$/.test(digits)) {
    return "";
  }
  return digits;
}

function isWhatsAppHref(href) {
  const text = normalizeText(href).toLowerCase();
  return (
    text.includes("wa.me/") ||
    text.includes("web.whatsapp.com/send") ||
    text.includes("api.whatsapp.com/send")
  );
}

function buildWhatsAppUrl(templateHref, phone) {
  const fallbackPhone = normalizePhone(phone) || DEFAULT_WHATSAPP_PHONE;

  try {
    const parsed = new URL(templateHref, window.location.origin);
    const text = parsed.searchParams.get("text");
    const params = new URLSearchParams();
    if (text) {
      params.set("text", text);
    }
    return `https://wa.me/${fallbackPhone}${params.toString() ? `?${params.toString()}` : ""}`;
  } catch {
    return `https://wa.me/${fallbackPhone}`;
  }
}

function updateAllWhatsAppLinks(phone) {
  if (typeof document === "undefined") {
    return;
  }

  const normalizedPhone = normalizePhone(phone) || DEFAULT_WHATSAPP_PHONE;
  const anchors = document.querySelectorAll("a[href]");

  anchors.forEach((anchor) => {
    const currentHref = normalizeText(anchor.getAttribute("href"));
    const template = normalizeText(anchor.dataset?.laptopexWhatsappTemplate) || currentHref;
    if (!isWhatsAppHref(template) && !isWhatsAppHref(currentHref)) {
      return;
    }

    const stableTemplate = isWhatsAppHref(template) ? template : currentHref;
    anchor.dataset.laptopexWhatsappTemplate = stableTemplate;
    anchor.dataset.laptopexWhatsappLink = "1";
    anchor.setAttribute("href", buildWhatsAppUrl(stableTemplate, normalizedPhone));
  });
}

export default function WhatsAppLeadClient() {
  const pathname = usePathname();
  const fallbackPhoneRef = useRef(DEFAULT_WHATSAPP_PHONE);
  const skip = shouldSkipPath(pathname);

  useEffect(() => {
    if (skip) {
      return;
    }

    ensureRfidCookie();
    updateAllWhatsAppLinks(fallbackPhoneRef.current);

    let cancelled = false;

    async function fetchDynamicNumber() {
      try {
        const response = await fetch("/api/get-whatsapp-number", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || cancelled) {
          return;
        }

        const phone = normalizePhone(data?.phone);
        if (!phone) {
          return;
        }

        fallbackPhoneRef.current = phone;
        updateAllWhatsAppLinks(phone);
      } catch {
        // Keep fallback number on API failures.
      }
    }

    fetchDynamicNumber();
    return () => {
      cancelled = true;
    };
  }, [pathname, skip]);

  useEffect(() => {
    if (skip) {
      return;
    }

    async function onDocumentClick(event) {
      const anchor = event.target?.closest?.("a[data-laptopex-whatsapp-link='1']");
      if (!anchor) {
        return;
      }

      if (event.defaultPrevented) {
        return;
      }
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      event.preventDefault();

      const templateHref =
        normalizeText(anchor.dataset?.laptopexWhatsappTemplate) ||
        normalizeText(anchor.getAttribute("href"));
      const rfid = ensureRfidCookie();
      const pageUrl = window.location.href;
      const timestamp = new Date().toISOString();
      const trackingContext = getVisitorTrackingContext();

      let phone = fallbackPhoneRef.current;

      try {
        const response = await fetch("/api/whatsapp-click", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page_url: pageUrl,
            timestamp,
            rfid,
            tracking: trackingContext?.tracking || {},
            sessionId: trackingContext?.sessionId || "",
            location: trackingContext?.location || {},
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok && normalizePhone(data?.phone)) {
          phone = normalizePhone(data.phone);
          fallbackPhoneRef.current = phone;
        }
      } catch {
        // Ignore and use fallback.
      }

      window.location.assign(buildWhatsAppUrl(templateHref, phone));
    }

    document.addEventListener("click", onDocumentClick);
    return () => {
      document.removeEventListener("click", onDocumentClick);
    };
  }, [skip]);

  return null;
}
