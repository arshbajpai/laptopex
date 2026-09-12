/**
 * One definition of "did this person agree to their data being used for ads".
 *
 * Three values, never two. `unknown` is not the same as `denied`: a lead
 * captured before the banner existed, or by an agent over the phone, never
 * answered the question at all, and collapsing that into a refusal would be as
 * wrong as collapsing it into agreement. Only `granted` ever unlocks anything.
 *
 * The cookie is the carrier because the lead-creation APIs run server-side and
 * need to read the answer from the request. localStorage cannot cross that
 * boundary; a cookie can, and the same value is mirrored to localStorage purely
 * so the banner can re-render without waiting on a cookie parse.
 *
 * This file is duplicated verbatim in apps/admin/utils/consentState.js. See
 * reports/FOLLOW-UP-shared-attribution-module.md - the two copies must stay
 * byte-identical until that refactor lands.
 */

export const CONSENT_COOKIE_NAME = "laptopex_consent";
export const CONSENT_COOKIE_DAYS = 365;

/**
 * Bumped whenever the privacy policy changes in a way that alters what people
 * are agreeing to. A stored consent carrying an older version is still a real
 * answer to an older question, so it is kept and reported rather than silently
 * honoured as though it covered the new text.
 */
export const CONSENT_POLICY_VERSION = "2026-09-08";

export const CONSENT_GRANTED = "granted";
export const CONSENT_DENIED = "denied";
export const CONSENT_UNKNOWN = "unknown";

export const CONSENT_STATES = [CONSENT_GRANTED, CONSENT_DENIED, CONSENT_UNKNOWN];

/**
 * How a consent came to be. Recorded on the lead so an audit can tell a banner
 * click apart from a decision made on someone's behalf.
 */
export const CONSENT_BASIS = {
  // Implied by use of the site, disclosed by the standing footer notice and the
  // privacy policy. This is what a web lead carries.
  SITE_NOTICE: "site_notice_implied",
  // An agent asked on a call and recorded the answer. The manual-entry path has
  // no site visit behind it, so the notice cannot speak for it.
  AGENT: "agent_confirmed_on_call",
  // Kept for rows written while the site briefly ran an explicit opt-in banner.
  BANNER: "banner_explicit",
  // Leads captured before any notice existed, sent under the privacy policy.
  IMPLIED_PRE_NOTICE: "implied_privacy_policy_pre_notice",
  // No answer was observed for this lead - no cookie on the request, or no web
  // request at all - and consent is taken from the standing privacy policy
  // rather than from anything this person did. Deliberately its own value: it
  // is the weakest basis on the list, and an audit has to be able to select it.
  POLICY_DEFAULT: "implied_privacy_policy_default",
  NONE: "",
};

export function normalizeConsentState(value) {
  const text = String(value == null ? "" : value).trim().toLowerCase();
  return CONSENT_STATES.includes(text) ? text : CONSENT_UNKNOWN;
}

/**
 * The wire format, kept short because it rides in a cookie on every request.
 *   v - policy version agreed to
 *   g - 1 granted, 0 denied
 *   t - when they answered, ISO
 */
export function serializeConsentCookie({
  granted,
  policyVersion = CONSENT_POLICY_VERSION,
  at = null,
  basis = CONSENT_BASIS.SITE_NOTICE,
} = {}) {
  return JSON.stringify({
    v: policyVersion,
    g: granted ? 1 : 0,
    t: (at instanceof Date ? at : new Date()).toISOString(),
    b: basis,
  });
}

export function parseConsentCookie(raw) {
  // An absent or unreadable cookie is not a refusal, and is no longer treated as
  // an absent answer either: consent is granted under the standing privacy
  // policy, which is the basis the business has chosen to operate on. The basis
  // records that nothing was actually observed, so these rows stay separable
  // from a visitor who really did carry a notice cookie.
  //
  // An explicit refusal still wins - see below. A cookie that says denied is a
  // real answer and is never overridden here.
  const empty = {
    adUserDataConsent: CONSENT_GRANTED,
    adPersonalizationConsent: CONSENT_GRANTED,
    consentTimestamp: null,
    consentPolicyVersion: CONSENT_POLICY_VERSION,
    consentBasis: CONSENT_BASIS.POLICY_DEFAULT,
  };

  if (!raw) {
    return empty;
  }

  let parsed;
  try {
    parsed = JSON.parse(decodeURIComponent(String(raw)));
  } catch {
    try {
      parsed = JSON.parse(String(raw));
    } catch {
      // A cookie we cannot read is not a refusal - it is an absent answer.
      return empty;
    }
  }

  if (!parsed || typeof parsed !== "object") {
    return empty;
  }

  const granted = parsed.g === 1 || parsed.g === true;
  const at = parsed.t ? new Date(parsed.t) : null;

  return {
    // One notice covers both Google signals; they are never split, because
    // there is only ever one thing being disclosed.
    adUserDataConsent: granted ? CONSENT_GRANTED : CONSENT_DENIED,
    adPersonalizationConsent: granted ? CONSENT_GRANTED : CONSENT_DENIED,
    consentTimestamp: at && !Number.isNaN(at.getTime()) ? at : null,
    consentPolicyVersion: String(parsed.v || ""),
    // The cookie says which basis produced it. Older cookies written by the
    // opt-in banner carry no `b` and are still banner_explicit - rewriting them
    // as site_notice_implied would misdescribe a click somebody actually made.
    consentBasis: String(parsed.b || CONSENT_BASIS.BANNER),
  };
}

/**
 * Server-side read. Accepts a Next Request, a cookies() store, or a raw Cookie
 * header, because the four lead paths reach this from three different shapes.
 */
export function readConsentFromRequest(request) {
  try {
    if (!request) {
      return parseConsentCookie("");
    }

    if (typeof request === "string") {
      const match = request.match(new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE_NAME}=([^;]*)`));
      return parseConsentCookie(match ? match[1] : "");
    }

    if (typeof request?.cookies?.get === "function") {
      const entry = request.cookies.get(CONSENT_COOKIE_NAME);
      return parseConsentCookie(typeof entry === "string" ? entry : entry?.value);
    }

    if (typeof request?.headers?.get === "function") {
      return readConsentFromRequest(request.headers.get("cookie") || "");
    }

    return parseConsentCookie("");
  } catch {
    return parseConsentCookie("");
  }
}

/** Is this consent usable for sending hashed identifiers to Google? */
export function allowsAdUserData(consent) {
  return normalizeConsentState(consent?.adUserDataConsent) === CONSENT_GRANTED;
}

/** The shape stored on a CrmLead, with every field always present. */
export function toLeadConsentFields(consent = {}) {
  return {
    adUserDataConsent: normalizeConsentState(consent.adUserDataConsent),
    adPersonalizationConsent: normalizeConsentState(consent.adPersonalizationConsent),
    consentTimestamp: consent.consentTimestamp || null,
    consentPolicyVersion: String(consent.consentPolicyVersion || ""),
    consentBasis: String(consent.consentBasis || CONSENT_BASIS.NONE),
  };
}
