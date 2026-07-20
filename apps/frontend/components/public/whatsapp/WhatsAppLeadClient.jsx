"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";

const DEFAULT_WHATSAPP_PHONE = "917983990134";
const RFID_MESSAGE_GAP = "\n\n\n\n\n";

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

function removeTrackingLines(templateText) {
  return String(templateText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !/^\s*(rfid|refid)\s*:/i.test(line))
    .join("\n")
    .trim();
}

function stripLeadingGreeting(messageText) {
  const text = String(messageText || "").trim();
  if (!text) {
    return "";
  }

  if (/^(?:hi|hello)(?:\s+[a-z0-9&.'-]+){0,4}$/i.test(text)) {
    return "";
  }

  const greetingPrefixMatch = text.match(
    /^(?:hi|hello)(?:\s+[a-z0-9&.'-]+){0,4}\s*,\s*([\s\S]+)$/i,
  );
  if (greetingPrefixMatch?.[1]) {
    return greetingPrefixMatch[1].trim();
  }

  const lines = text.split("\n");
  if (lines.length > 1 && /^(?:hi|hello)(?:\s+[a-z0-9&.'-]+){0,4}$/i.test(lines[0].trim())) {
    return lines.slice(1).join("\n").trim();
  }

  return text;
}

function buildMessageText(templateText, rfid, assignedUserName = "") {
  const normalizedRfid = normalizeText(rfid).toUpperCase();
  const normalizedAssignedUserName = normalizeText(assignedUserName);
  const cleanedText = removeTrackingLines(templateText);
  const personalizedBody = normalizedAssignedUserName
    ? stripLeadingGreeting(cleanedText)
    : cleanedText;
  const finalBody = normalizedAssignedUserName
    ? personalizedBody
      ? `Hi ${normalizedAssignedUserName}, ${personalizedBody}`
      : `Hi ${normalizedAssignedUserName}`
    : cleanedText;

  if (!normalizedRfid) {
    return finalBody;
  }

  return finalBody
    ? `RFID: ${normalizedRfid}${RFID_MESSAGE_GAP}${finalBody}`
    : `RFID: ${normalizedRfid}`;
}

function buildWhatsAppUrl(templateHref, phone, { rfid = "", assignedUserName = "" } = {}) {
  const fallbackPhone = normalizePhone(phone) || DEFAULT_WHATSAPP_PHONE;

  try {
    const parsed = new URL(templateHref, window.location.origin);
    const text = parsed.searchParams.get("text");
    const params = new URLSearchParams();
    const messageText = buildMessageText(text, rfid, assignedUserName);
    if (messageText) {
      params.set("text", messageText);
    }
    return `https://wa.me/${fallbackPhone}${params.toString() ? `?${params.toString()}` : ""}`;
  } catch {
    return `https://wa.me/${fallbackPhone}`;
  }
}

function updateAllWhatsAppLinks(phone, { rfid = "", assignedUserName = "" } = {}) {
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
    anchor.setAttribute(
      "href",
      buildWhatsAppUrl(stableTemplate, normalizedPhone, { rfid, assignedUserName }),
    );
  });
}

export default function WhatsAppLeadClient() {
  const pathname = usePathname();
  const fallbackPhoneRef = useRef(DEFAULT_WHATSAPP_PHONE);
  const fallbackAssignedUserNameRef = useRef("");
  const skip = shouldSkipPath(pathname);

  useEffect(() => {
    if (skip) {
      return;
    }

    const rfid = ensureRfidCookie();
    updateAllWhatsAppLinks(fallbackPhoneRef.current, {
      rfid,
      assignedUserName: fallbackAssignedUserNameRef.current,
    });

    let cancelled = false;

    async function fetchDynamicNumber() {
      try {
        const response = await fetch(
          rfid ? `/api/get-whatsapp-number?rfid=${encodeURIComponent(rfid)}` : "/api/get-whatsapp-number",
          {
          method: "GET",
          cache: "no-store",
          },
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok || cancelled) {
          return;
        }

        const phone = normalizePhone(data?.phone);
        const assignedUserName = normalizeText(data?.assignedUserName);
        if (!phone) {
          return;
        }

        fallbackPhoneRef.current = phone;
        fallbackAssignedUserNameRef.current = assignedUserName;
        updateAllWhatsAppLinks(phone, { rfid, assignedUserName });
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
      let assignedUserName = fallbackAssignedUserNameRef.current;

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
          assignedUserName = normalizeText(data?.assignedUserName);
          fallbackPhoneRef.current = phone;
          fallbackAssignedUserNameRef.current = assignedUserName;
        }
      } catch {
        // Ignore and use fallback.
      }

      if (typeof window.dataLayer !== "undefined") {
        window.dataLayer.push({ event: "whatsapp_chat" });
      }

      setTimeout(() => {
        window.location.assign(buildWhatsAppUrl(templateHref, phone, { rfid, assignedUserName }));
      }, 100);
    }

    document.addEventListener("click", onDocumentClick);
    return () => {
      document.removeEventListener("click", onDocumentClick);
    };
  }, [skip]);

  return null;
}
