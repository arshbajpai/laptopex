"use client";

import { useEffect, useState } from "react";
import {
  CONSENT_COOKIE_DAYS,
  CONSENT_COOKIE_NAME,
  CONSENT_POLICY_VERSION,
  serializeConsentCookie,
} from "@/utils/consentState";

/**
 * The consent banner.
 *
 * Renders nothing until it has confirmed there is no stored answer, so a
 * returning visitor never sees a flash of it. The check runs in an effect
 * rather than during render because the server has no way to know what is in
 * the visitor's cookie jar at prerender time - every page on this site is
 * cached or static, and reading cookies during render would deopt all of them
 * to per-request rendering.
 *
 * Accepting writes the cookie first and only then calls consent update, so a
 * reload during the same tick still finds the answer.
 */
export default function ConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const match = document.cookie.match(
        new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE_NAME}=([^;]*)`),
      );
      if (match) {
        return;
      }
      // A tick's delay keeps the banner out of the largest-contentful-paint
      // measurement while still being there before anyone reads the page.
      const timer = window.setTimeout(() => setVisible(true), 800);
      return () => window.clearTimeout(timer);
    } catch {
      // A browser that will not give us document.cookie cannot store an answer
      // either, so asking would be a dialog with no outcome.
    }
    return undefined;
  }, []);

  function accept() {
    const value = serializeConsentCookie({ granted: true, policyVersion: CONSENT_POLICY_VERSION });
    try {
      const maxAge = CONSENT_COOKIE_DAYS * 24 * 60 * 60;
      document.cookie = `${CONSENT_COOKIE_NAME}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax`;
      try {
        window.localStorage.setItem(CONSENT_COOKIE_NAME, value);
      } catch {
        // Private mode. The cookie is the one that matters.
      }

      if (typeof window.gtag === "function") {
        window.gtag("consent", "update", {
          ad_user_data: "granted",
          ad_personalization: "granted",
          ad_storage: "granted",
          analytics_storage: "granted",
        });
      }
      window.__laptopexConsent = { granted: true, stored: JSON.parse(value) };
    } catch {
      // Nothing recoverable here; hiding the banner anyway would be worse than
      // leaving it up, so it stays and the visitor can try again.
      return;
    }
    setVisible(false);
  }

  if (!visible) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Privacy and cookie consent"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 2147483000,
        background: "#111827",
        color: "#f9fafb",
        padding: "14px 16px",
        boxShadow: "0 -2px 12px rgba(0,0,0,0.25)",
        fontSize: "14px",
        lineHeight: 1.5,
      }}
    >
      <div
        style={{
          maxWidth: "1180px",
          margin: "0 auto",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <p style={{ margin: 0, flex: "1 1 420px" }}>
          We use cookies and share your contact details in a securely hashed form with
          advertising partners to measure how well our ads work. By continuing, you agree to
          our{" "}
          <a
            href="/privacy-policy"
            style={{ color: "#93c5fd", textDecoration: "underline" }}
          >
            Privacy Policy
          </a>
          .
        </p>
        <button
          type="button"
          onClick={accept}
          style={{
            flex: "0 0 auto",
            background: "#2563eb",
            color: "#ffffff",
            border: "none",
            borderRadius: "6px",
            padding: "10px 22px",
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          OK, I Agree
        </button>
      </div>
    </div>
  );
}
