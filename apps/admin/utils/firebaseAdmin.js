import admin from "firebase-admin";

let initializeAttempted = false;
let cachedError = "";

function normalizeText(value) {
  return String(value || "").trim();
}

function parseServiceAccountFromEnv() {
  const directJson = normalizeText(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (directJson) {
    try {
      return JSON.parse(directJson);
    } catch {
      throw new Error("Invalid FIREBASE_SERVICE_ACCOUNT_JSON.");
    }
  }

  const base64Json = normalizeText(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64);
  if (base64Json) {
    try {
      const decoded = Buffer.from(base64Json, "base64").toString("utf8");
      return JSON.parse(decoded);
    } catch {
      throw new Error("Invalid FIREBASE_SERVICE_ACCOUNT_BASE64.");
    }
  }

  return null;
}

function ensureFirebaseAdminInitialized() {
  if (admin.apps.length > 0) {
    return true;
  }
  if (initializeAttempted) {
    return false;
  }

  initializeAttempted = true;

  try {
    const serviceAccount = parseServiceAccountFromEnv();
    if (!serviceAccount) {
      cachedError = "Firebase service account env is missing.";
      return false;
    }

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    cachedError = "";
    return true;
  } catch (error) {
    cachedError = normalizeText(error?.message) || "Firebase admin init failed.";
    return false;
  }
}

export function getFirebaseMessaging() {
  const ok = ensureFirebaseAdminInitialized();
  if (!ok) {
    return null;
  }
  return admin.messaging();
}

export function getFirebaseAdminError() {
  return cachedError;
}
