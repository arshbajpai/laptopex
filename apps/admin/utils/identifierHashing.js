import crypto from "node:crypto";

/**
 * SHA-256 user identifiers for the Data Manager API.
 *
 * Google matches an offline conversion to a click either by a click id or by a
 * hashed contact detail. The click id is exact and needs no consent handling;
 * this is the fallback for the leads that never carried one - the phone_call
 * path has 2.5% click-id coverage, and PMax store campaigns are almost entirely
 * phone leads, so without this those campaigns report zero conversions forever.
 *
 * Normalisation is not cosmetic. Google hashes its own copy the same way and
 * compares the digests, so "+919876543210", "9876543210" and "09876543210" have
 * to reduce to one string before hashing or the match silently fails - and a
 * failed match looks exactly like a successful upload, because unmatched events
 * are discarded without an error.
 *
 * Raw values never leave this process. Only the hex digest is stored on the
 * queue row and only the digest is sent.
 *
 * This file is duplicated verbatim in apps/frontend/utils/identifierHashing.js.
 * See reports/FOLLOW-UP-shared-attribution-module.md.
 */

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Indian mobile numbers to E.164.
 *
 * The CRM stores them as 91XXXXXXXXXX via normalizePhone(), but leads imported
 * from WordPress and typed by agents carry every other shape, so this accepts
 * them all and refuses anything it cannot resolve rather than hashing a partial
 * number that would never match.
 */
export function normalizePhoneE164(value) {
  let digits = String(value == null ? "" : value).replace(/\D+/g, "");
  if (!digits) {
    return "";
  }

  // 0XXXXXXXXXX - the domestic trunk prefix.
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  // 00 91 ... - the old international access code.
  if (digits.length > 12 && digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  // A bare subscriber number is Indian by assumption; this CRM has no other market.
  if (digits.length === 10) {
    digits = `91${digits}`;
  }

  // E.164 allows 8-15 digits. Anything shorter is a landline fragment or junk.
  if (!/^\d{11,15}$/.test(digits)) {
    return "";
  }

  return `+${digits}`;
}

export function normalizeEmailForHashing(value) {
  const email = String(value == null ? "" : value).trim().toLowerCase();
  // Deliberately no gmail dot/plus stripping: Google's own docs treat the
  // address as given, and silently rewriting someone's address to something
  // they never typed is a guess dressed up as normalisation.
  return /^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email) ? email : "";
}

export function hashPhone(value) {
  const normalized = normalizePhoneE164(value);
  return normalized ? sha256Hex(normalized) : "";
}

export function hashEmail(value) {
  const normalized = normalizeEmailForHashing(value);
  return normalized ? sha256Hex(normalized) : "";
}

/**
 * The identifiers for one lead, in the shape the ingest body wants.
 *
 * Returns an empty array when nothing is usable, which the caller treats as
 * "this lead cannot be matched by contact detail" - never as an error.
 */
export function buildUserIdentifiers(lead = {}) {
  const identifiers = [];

  // Field names are the Data Manager API's, taken from its own discovery
  // document rather than from the Google Ads API, which calls the same things
  // hashedPhoneNumber and hashedEmail. Sending those names is rejected outright:
  //   Invalid JSON payload received. Unknown name "userIdentifiers" ...
  const phone = hashPhone(lead?.mobile);
  if (phone) {
    identifiers.push({ phoneNumber: phone });
  }

  const email = hashEmail(lead?.email);
  if (email) {
    identifiers.push({ emailAddress: email });
  }

  return identifiers;
}
