import { CONSENT_COOKIE_NAME } from "@/utils/consentState";

/**
 * Google Consent Mode v2 defaults, as a string injected into <head>.
 *
 * Ordering is the whole point. GTM container GTM-5FNDJQT is loaded from
 * buildTrackingBootstrapScript() at the end of <body>, on window.load. Consent
 * Mode only works if the `default` command is already sitting in dataLayer when
 * the container initialises - a default pushed afterwards is ignored and every
 * tag behaves as though consent were granted. Putting this in <head> puts it
 * ahead of the container by the width of the whole document.
 *
 * It deliberately does NOT touch buildTrackingBootstrapScript(). That function
 * loads the Ads tag, GA4, Meta Pixel and Clarity and is the piece Google Ads
 * tag diagnostics checks for; changing its shape to thread consent through it
 * would put every one of those at risk to save one script tag.
 *
 * The site has no gtag.js loader by design (the Google Tag fires from inside
 * GTM), so the `gtag` shim here is exactly the two lines Google's own snippet
 * uses: push the raw `arguments` object into dataLayer. GTM's consent API reads
 * those directly; it does not need gtag.js to be present.
 *
 * Regional note: defaults are denied everywhere, including India. That is
 * stricter than the DPDP Act requires and is the safe direction to be wrong in
 * - a denied default costs measurement, a granted default costs consent.
 */
export function buildConsentModeScript() {
  return `(function(){
  try {
    var p = (window.location && window.location.pathname) || "";
    if (p.indexOf("/admin") === 0) { return; }

    window.dataLayer = window.dataLayer || [];
    function gtag(){ window.dataLayer.push(arguments); }
    window.gtag = window.gtag || gtag;

    gtag("consent", "default", {
      ad_user_data: "denied",
      ad_personalization: "denied",
      ad_storage: "denied",
      analytics_storage: "denied",
      functionality_storage: "granted",
      security_storage: "granted",
      wait_for_update: 500
    });

    var raw = "";
    var m = document.cookie.match(/(?:^|;\\s*)${CONSENT_COOKIE_NAME}=([^;]*)/);
    if (m) { raw = decodeURIComponent(m[1]); }

    var granted = false;
    var stored = null;
    if (raw) {
      try { stored = JSON.parse(raw); } catch (e) { stored = null; }
      granted = !!(stored && (stored.g === 1 || stored.g === true));
    }

    if (granted) {
      gtag("consent", "update", {
        ad_user_data: "granted",
        ad_personalization: "granted",
        ad_storage: "granted",
        analytics_storage: "granted"
      });
    }

    // Read by the banner so it can decide whether to render without
    // re-parsing, and by nothing else.
    window.__laptopexConsent = { granted: granted, stored: stored };
  } catch (e) {}
})();`;
}
