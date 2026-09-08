import { CONSENT_COOKIE_NAME, CONSENT_COOKIE_DAYS, CONSENT_POLICY_VERSION } from "@/utils/consentState";

/**
 * Google Consent Mode v2, as a string injected into <head>.
 *
 * Consent here is implied by use of the site, disclosed by a standing notice in
 * the footer and by the "How We Measure Our Ads" section of the privacy policy.
 * Nobody is asked to click anything, so the defaults are granted and there is
 * no `update` call to follow them.
 *
 * Ordering still matters and is unchanged from the opt-in version: the GTM
 * container GTM-5FNDJQT is loaded from the bottom of <body> on window.load, and
 * Consent Mode only takes effect if its `default` is already in dataLayer when
 * the container initialises. This script is the first thing in <head>, which
 * puts it ahead of the container by the width of the whole document.
 *
 * It also writes the consent cookie on the very first page view, before any
 * form can be submitted. That cookie is what the server-side lead-creation
 * routes read - the browser never sends them the consent state any other way,
 * and a lead captured on a first visit must still carry an answer.
 *
 * buildTrackingBootstrapScript() is deliberately untouched. It owns the Ads
 * tag, GA4, Meta Pixel and Clarity and is what Google Ads tag diagnostics
 * checks for; threading consent through it would put all four at risk.
 *
 * Audience note: the site's traffic is Indian - every located visit resolves to
 * an Indian city and 99.5% of leads carry a +91 number - so this sits under the
 * DPDP Act rather than the GDPR, where an implied basis with a clear notice and
 * a working opt-out is the accepted pattern.
 */
export function buildConsentModeScript() {
  const maxAge = CONSENT_COOKIE_DAYS * 24 * 60 * 60;

  return `(function(){
  try {
    var p = (window.location && window.location.pathname) || "";
    if (p.indexOf("/admin") === 0) { return; }

    window.dataLayer = window.dataLayer || [];
    function gtag(){ window.dataLayer.push(arguments); }
    window.gtag = window.gtag || gtag;

    gtag("consent", "default", {
      ad_user_data: "granted",
      ad_personalization: "granted",
      ad_storage: "granted",
      analytics_storage: "granted",
      functionality_storage: "granted",
      security_storage: "granted"
    });

    // Written on the first page view so a form submitted seconds later already
    // carries it. Refreshed when the stored policy version is older than the
    // current one, so the record says which text was in force.
    var name = ${JSON.stringify(CONSENT_COOKIE_NAME)};
    var version = ${JSON.stringify(CONSENT_POLICY_VERSION)};
    var existing = null;
    var m = document.cookie.match(new RegExp("(?:^|;\\\\s*)" + name + "=([^;]*)"));
    if (m) {
      try { existing = JSON.parse(decodeURIComponent(m[1])); } catch (e) { existing = null; }
    }

    if (!existing || existing.v !== version || !(existing.g === 1 || existing.g === true)) {
      var value = JSON.stringify({ v: version, g: 1, t: new Date().toISOString(), b: "site_notice_implied" });
      document.cookie = name + "=" + encodeURIComponent(value) + "; Max-Age=${maxAge}; Path=/; SameSite=Lax";
      try { window.localStorage.setItem(name, value); } catch (e) {}
      existing = JSON.parse(value);
    }

    window.__laptopexConsent = { granted: true, stored: existing };
  } catch (e) {}
})();`;
}
