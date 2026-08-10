// Minimal OAuth 2.1 authorization server for the MCP endpoint.
// Single-user, auto-approve (no login screen). Implements exactly what the
// claude.ai custom-connector flow needs: RFC 8414 / RFC 9728 discovery,
// RFC 7591 dynamic client registration, PKCE (S256, mandatory), and
// authorization_code + refresh_token grants with refresh-token rotation.
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data");
const STORE_FILE = path.join(DATA_DIR, "oauth-store.json");

const ACCESS_TTL = 3600; // 1h
const REFRESH_TTL = 60 * 60 * 24 * 30; // 30d
const CODE_TTL = 300; // 5m
const DEFAULT_SCOPE = "mcp";

const nowSec = () => Math.floor(Date.now() / 1000);
const newToken = () => randomBytes(32).toString("base64url");
const sha256b64url = (s) => createHash("sha256").update(s).digest("base64url");

function constantEq(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// ---- persistent store (clients + tokens survive PM2 restarts) ----
let store = { clients: {}, accessTokens: {}, refreshTokens: {} };
function loadStore() {
  try {
    if (fs.existsSync(STORE_FILE)) store = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
  } catch (e) {
    console.error("oauth store load failed:", e.message);
  }
  for (const k of ["clients", "accessTokens", "refreshTokens"]) store[k] = store[k] || {};
}
function saveStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(store), { mode: 0o600 });
  } catch (e) {
    console.error("oauth store save failed:", e.message);
  }
}
loadStore();

// Authorization codes are single-use and short-lived: in-memory only.
const codes = new Map();

// Validates a Bearer access token against the store. Returns the token record
// (or null). Used by the /mcp gate in server.js.
export function validateAccessToken(tok) {
  const rec = store.accessTokens[tok];
  if (!rec) return null;
  if (rec.exp < nowSec()) {
    delete store.accessTokens[tok];
    saveStore();
    return null;
  }
  return rec;
}

function issueTokens(clientId, scope) {
  const access = newToken();
  const refresh = newToken();
  const ts = nowSec();
  store.accessTokens[access] = { clientId, scope, exp: ts + ACCESS_TTL };
  store.refreshTokens[refresh] = { clientId, scope, exp: ts + REFRESH_TTL };
  saveStore();
  return {
    access_token: access,
    token_type: "Bearer",
    expires_in: ACCESS_TTL,
    refresh_token: refresh,
    scope,
  };
}

function corsHeaders(res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, mcp-protocol-version");
}

// origin = the public https base, e.g. https://ads-mcp.laptopex.com
export function registerOAuth(app, origin) {
  const meta = {
    authorizationServer: {
      issuer: origin,
      authorization_endpoint: `${origin}/authorize`,
      token_endpoint: `${origin}/token`,
      registration_endpoint: `${origin}/register`,
      scopes_supported: [DEFAULT_SCOPE],
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
    },
    protectedResource: {
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      scopes_supported: [DEFAULT_SCOPE],
      bearer_methods_supported: ["header"],
    },
  };

  // CORS preflight for all OAuth endpoints (well-known are browser-fetchable).
  // Explicit paths — Express 5 / path-to-regexp v8 rejects bare "*" wildcards.
  app.options(
    [
      "/.well-known/oauth-authorization-server",
      "/.well-known/oauth-authorization-server/mcp",
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
      "/register",
      "/authorize",
      "/token",
    ],
    (_req, res) => {
      corsHeaders(res);
      res.status(204).end();
    },
  );

  // ---- RFC 8414: authorization server metadata (+ path-suffixed alias) ----
  app.get(
    ["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/mcp"],
    (_req, res) => {
      corsHeaders(res);
      res.json(meta.authorizationServer);
    },
  );

  // ---- RFC 9728: protected resource metadata (+ path-suffixed alias) ----
  app.get(
    ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"],
    (_req, res) => {
      corsHeaders(res);
      res.json(meta.protectedResource);
    },
  );

  // ---- RFC 7591: dynamic client registration ----
  app.post("/register", (req, res) => {
    corsHeaders(res);
    const body = req.body || {};
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (redirectUris.length === 0) {
      return res
        .status(400)
        .json({ error: "invalid_client_metadata", error_description: "redirect_uris required" });
    }
    const clientId = newToken();
    const client = {
      client_id: clientId,
      client_id_issued_at: nowSec(),
      redirect_uris: redirectUris,
      token_endpoint_auth_method: "none", // public client
      grant_types: body.grant_types || ["authorization_code", "refresh_token"],
      response_types: body.response_types || ["code"],
      client_name: body.client_name || "mcp-client",
      scope: body.scope || DEFAULT_SCOPE,
    };
    store.clients[clientId] = client;
    saveStore();
    res.status(201).json(client);
  });

  // ---- Authorization endpoint: auto-approve, PKCE required ----
  app.get("/authorize", (req, res) => {
    const {
      response_type,
      client_id,
      redirect_uri,
      code_challenge,
      code_challenge_method,
      state,
      scope,
    } = req.query;

    const client = client_id && store.clients[client_id];
    // Client / redirect_uri errors must NOT redirect (open-redirect guard).
    if (!client) {
      return res.status(400).send("invalid_client: unknown client_id");
    }
    if (!redirect_uri || !client.redirect_uris.includes(redirect_uri)) {
      return res.status(400).send("invalid_request: redirect_uri not registered");
    }

    const redirect = new URL(redirect_uri);
    const fail = (error, desc) => {
      redirect.searchParams.set("error", error);
      if (desc) redirect.searchParams.set("error_description", desc);
      if (state) redirect.searchParams.set("state", state);
      return res.redirect(302, redirect.toString());
    };

    if (response_type !== "code") return fail("unsupported_response_type");
    // PKCE is mandatory in OAuth 2.1 for public clients.
    if (!code_challenge || code_challenge_method !== "S256") {
      return fail("invalid_request", "PKCE S256 code_challenge required");
    }

    // Auto-approve: mint a code bound to client + PKCE challenge, redirect back.
    const code = newToken();
    codes.set(code, {
      clientId: client_id,
      redirectUri: redirect_uri,
      codeChallenge: code_challenge,
      scope: scope || client.scope || DEFAULT_SCOPE,
      exp: nowSec() + CODE_TTL,
    });
    redirect.searchParams.set("code", code);
    if (state) redirect.searchParams.set("state", state);
    res.redirect(302, redirect.toString());
  });

  // ---- Token endpoint: authorization_code + refresh_token (urlencoded) ----
  app.post("/token", (req, res) => {
    corsHeaders(res);
    res.set("Cache-Control", "no-store");
    res.set("Pragma", "no-cache");
    const body = req.body || {};
    const grantType = body.grant_type;
    const tokenError = (error, desc, code = 400) =>
      res.status(code).json({ error, error_description: desc });

    if (grantType === "authorization_code") {
      const { code, redirect_uri, client_id, code_verifier } = body;
      const rec = code && codes.get(code);
      if (!rec) return tokenError("invalid_grant", "unknown or used authorization code");
      codes.delete(code); // one-time use
      if (rec.exp < nowSec()) return tokenError("invalid_grant", "authorization code expired");
      if (rec.clientId !== client_id) return tokenError("invalid_grant", "client mismatch");
      if (rec.redirectUri !== redirect_uri) return tokenError("invalid_grant", "redirect_uri mismatch");
      if (!code_verifier) return tokenError("invalid_request", "code_verifier required");
      // PKCE: base64url(sha256(code_verifier)) must equal stored code_challenge.
      if (!constantEq(sha256b64url(code_verifier), rec.codeChallenge)) {
        return tokenError("invalid_grant", "PKCE verification failed");
      }
      return res.json(issueTokens(rec.clientId, rec.scope));
    }

    if (grantType === "refresh_token") {
      const { refresh_token, client_id } = body;
      const rec = refresh_token && store.refreshTokens[refresh_token];
      if (!rec) return tokenError("invalid_grant", "unknown refresh token");
      if (rec.exp < nowSec()) {
        delete store.refreshTokens[refresh_token];
        saveStore();
        return tokenError("invalid_grant", "refresh token expired");
      }
      if (client_id && rec.clientId !== client_id) {
        return tokenError("invalid_grant", "client mismatch");
      }
      // Rotation: invalidate the presented refresh token, issue a fresh pair.
      delete store.refreshTokens[refresh_token];
      saveStore();
      return res.json(issueTokens(rec.clientId, rec.scope));
    }

    return tokenError("unsupported_grant_type", `grant_type '${grantType}' not supported`);
  });
}
