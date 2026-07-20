"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createDefaultGlobalSeo } from "@/config/seo-defaults";

const DEFAULT_INTEGRATIONS = Object.freeze({
  googleTagManagerId: "",
  googleAnalyticsId: "",
  googleAdsId: "",
  facebookPixelId: "",
  microsoftClarityId: "",
  googleSearchConsoleVerification: "",
  googleMerchantVerification: "",
  bingSiteVerification: "",
  facebookDomainVerification: "",
  recaptchaSiteKey: "",
  customScriptUrls: [],
  customInlineHeadScript: "",
  customInlineBodyScript: "",
});

const DEFAULT_GLOBAL_DEFAULTS = Object.freeze(createDefaultGlobalSeo());

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeScriptUrls(value) {
  return Array.from(
    new Set(
      String(value || "")
        .split(/\r?\n|,/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  disabled = false,
  type = "text",
  autoComplete,
}) {
  return (
    <label className="space-y-1">
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete={autoComplete}
        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
      />
    </label>
  );
}

export default function AdminSeoPage() {
  const [robotsContent, setRobotsContent] = useState("");
  const [defaults, setDefaults] = useState(DEFAULT_GLOBAL_DEFAULTS);
  const [integrations, setIntegrations] = useState(DEFAULT_INTEGRATIONS);
  const [recaptchaSecretKey, setRecaptchaSecretKey] = useState("");
  const [recaptchaSecretConfigured, setRecaptchaSecretConfigured] = useState(false);
  const [scriptUrlsText, setScriptUrlsText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [regeneratingSitemap, setRegeneratingSitemap] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const disabled = loading || saving || importing || regeneratingSitemap;

  const hasAnyIntegrationValue = useMemo(() => {
    return (
      Boolean(
        normalizeText(integrations.googleTagManagerId) ||
          normalizeText(integrations.googleAnalyticsId) ||
          normalizeText(integrations.googleAdsId) ||
          normalizeText(integrations.facebookPixelId) ||
          normalizeText(integrations.microsoftClarityId) ||
          normalizeText(integrations.googleSearchConsoleVerification) ||
          normalizeText(integrations.googleMerchantVerification) ||
          normalizeText(integrations.bingSiteVerification) ||
          normalizeText(integrations.facebookDomainVerification) ||
          normalizeText(integrations.recaptchaSiteKey),
      ) ||
      integrations.customScriptUrls.length > 0 ||
      normalizeText(integrations.customInlineHeadScript) ||
      normalizeText(integrations.customInlineBodyScript)
    );
  }, [integrations]);

  useEffect(() => {
    let cancelled = false;

    async function loadSeoSettings() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/admin/seo", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          if (!cancelled) {
            setError(data?.message || "Failed to load SEO settings.");
          }
          return;
        }

        if (!cancelled) {
          const nextDefaults = {
            ...DEFAULT_GLOBAL_DEFAULTS,
            ...(data?.settings?.defaults && typeof data.settings.defaults === "object"
              ? data.settings.defaults
              : {}),
          };
          const nextIntegrations = {
            ...DEFAULT_INTEGRATIONS,
            ...(data?.settings?.integrations && typeof data.settings.integrations === "object"
              ? data.settings.integrations
              : {}),
          };
          setDefaults(nextDefaults);
          setRobotsContent(data?.settings?.robotsContent || "");
          setIntegrations(nextIntegrations);
          setRecaptchaSecretConfigured(Boolean(data?.settings?.recaptcha?.secretConfigured));
          setRecaptchaSecretKey("");
          setScriptUrlsText((nextIntegrations.customScriptUrls || []).join("\n"));
        }
      } catch {
        if (!cancelled) {
          setError("Failed to load SEO settings.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadSeoSettings();

    return () => {
      cancelled = true;
    };
  }, []);

  function setIntegrationField(key, value) {
    setIntegrations((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  async function handleImportLive() {
    if (importing) {
      return;
    }

    setImporting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/seo/import-live", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to import settings from live site.");
        return;
      }

      const nextIntegrations = {
        ...DEFAULT_INTEGRATIONS,
        ...(data?.settings?.integrations && typeof data.settings.integrations === "object"
          ? data.settings.integrations
          : {}),
      };

      setIntegrations(nextIntegrations);
      setScriptUrlsText((nextIntegrations.customScriptUrls || []).join("\n"));
      setSuccess(data?.message || "Live SEO integrations imported.");
    } catch {
      setError("Failed to import settings from live site.");
    } finally {
      setImporting(false);
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        robotsContent,
        defaults,
        integrations: {
          ...integrations,
          customScriptUrls: normalizeScriptUrls(scriptUrlsText),
        },
      };
      if (normalizeText(recaptchaSecretKey)) {
        payload.recaptchaSecretKey = normalizeText(recaptchaSecretKey);
      }

      const response = await fetch("/api/admin/seo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.message || "Failed to save SEO settings.");
        return;
      }

      const nextIntegrations = {
        ...DEFAULT_INTEGRATIONS,
        ...(data?.settings?.integrations && typeof data.settings.integrations === "object"
          ? data.settings.integrations
          : {}),
      };
      const nextDefaults = {
        ...DEFAULT_GLOBAL_DEFAULTS,
        ...(data?.settings?.defaults && typeof data.settings.defaults === "object"
          ? data.settings.defaults
          : {}),
      };
      setDefaults(nextDefaults);
      setIntegrations(nextIntegrations);
      setRecaptchaSecretConfigured(Boolean(data?.settings?.recaptcha?.secretConfigured));
      setRecaptchaSecretKey("");
      setScriptUrlsText((nextIntegrations.customScriptUrls || []).join("\n"));
      setSuccess("SEO settings saved successfully.");
    } catch {
      setError("Failed to save SEO settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateSitemap() {
    if (regeneratingSitemap) {
      return;
    }

    setRegeneratingSitemap(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/seo/sitemap", {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to regenerate sitemap.");
        return;
      }

      setSuccess(data?.message || "Sitemap regenerated successfully.");
    } catch {
      setError("Failed to regenerate sitemap.");
    } finally {
      setRegeneratingSitemap(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">SEO Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage robots.txt, analytics tags, ad pixels and verification tokens.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/seo/redirects"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Redirect Manager
          </Link>
          <Link
            href="/seo/404-errors"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            404 Errors
          </Link>
          <a
            href="/sitemap_index.xml"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            View Sitemap
          </a>
          <button
            type="button"
            onClick={handleRegenerateSitemap}
            disabled={disabled}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {regeneratingSitemap ? "Regenerating..." : "Regenerate Sitemap"}
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <form onSubmit={handleSave} className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-900">Global SEO Defaults</h2>
            <p className="text-sm text-slate-600">
              Used as fallback for pages where page-level SEO/OG is missing.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <InputField
              label="Default Meta Title"
              value={defaults.defaultMetaTitle}
              onChange={(event) =>
                setDefaults((previous) => ({ ...previous, defaultMetaTitle: event.target.value }))
              }
              placeholder="Default meta title"
              disabled={disabled}
            />
            <InputField
              label="Default OG Title"
              value={defaults.defaultOgTitle}
              onChange={(event) =>
                setDefaults((previous) => ({ ...previous, defaultOgTitle: event.target.value }))
              }
              placeholder="Default Open Graph title"
              disabled={disabled}
            />
            <label className="space-y-1 md:col-span-2">
              <span className="block text-sm font-medium text-slate-700">Default Meta Description</span>
              <textarea
                rows={3}
                value={defaults.defaultMetaDescription}
                onChange={(event) =>
                  setDefaults((previous) => ({
                    ...previous,
                    defaultMetaDescription: event.target.value,
                  }))
                }
                placeholder="Default meta description"
                disabled={disabled}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="block text-sm font-medium text-slate-700">Default OG Description</span>
              <textarea
                rows={3}
                value={defaults.defaultOgDescription}
                onChange={(event) =>
                  setDefaults((previous) => ({
                    ...previous,
                    defaultOgDescription: event.target.value,
                  }))
                }
                placeholder="Default Open Graph description"
                disabled={disabled}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </label>
            <InputField
              label="Default OG Image URL"
              value={defaults.defaultOgImage}
              onChange={(event) =>
                setDefaults((previous) => ({ ...previous, defaultOgImage: event.target.value }))
              }
              placeholder="https://..."
              disabled={disabled}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Tracking + Verification</h2>
              <p className="text-sm text-slate-600">
                Import IDs from live WordPress and control all third-party scripts from one place.
              </p>
            </div>
            <button
              type="button"
              onClick={handleImportLive}
              disabled={disabled}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {importing ? "Importing..." : "Import From Live Site"}
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <InputField
              label="Google Tag Manager ID"
              value={integrations.googleTagManagerId}
              onChange={(event) => setIntegrationField("googleTagManagerId", event.target.value)}
              placeholder="GTM-XXXXXXX"
              disabled={disabled}
            />
            <InputField
              label="Google Analytics Measurement ID"
              value={integrations.googleAnalyticsId}
              onChange={(event) => setIntegrationField("googleAnalyticsId", event.target.value)}
              placeholder="G-XXXXXXXXXX"
              disabled={disabled}
            />
            <InputField
              label="Google Ads ID"
              value={integrations.googleAdsId}
              onChange={(event) => setIntegrationField("googleAdsId", event.target.value)}
              placeholder="AW-XXXXXXXXX"
              disabled={disabled}
            />
            <InputField
              label="Facebook Pixel ID"
              value={integrations.facebookPixelId}
              onChange={(event) => setIntegrationField("facebookPixelId", event.target.value)}
              placeholder="123456789012345"
              disabled={disabled}
            />
            <InputField
              label="Microsoft Clarity ID"
              value={integrations.microsoftClarityId}
              onChange={(event) => setIntegrationField("microsoftClarityId", event.target.value)}
              placeholder="elcpr2fso6"
              disabled={disabled}
            />
            <InputField
              label="reCAPTCHA Site Key"
              value={integrations.recaptchaSiteKey}
              onChange={(event) => setIntegrationField("recaptchaSiteKey", event.target.value)}
              placeholder="6LXXXXXXXXXXXXXX"
              disabled={disabled}
            />
            <div className="space-y-1">
              <InputField
                label="reCAPTCHA Secret Key"
                type="password"
                autoComplete="new-password"
                value={recaptchaSecretKey}
                onChange={(event) => setRecaptchaSecretKey(event.target.value)}
                placeholder={
                  recaptchaSecretConfigured
                    ? "Secret configured. Enter a new key to replace it."
                    : "Enter private secret key"
                }
                disabled={disabled}
              />
              <p className="text-xs text-slate-500">
                {recaptchaSecretConfigured
                  ? "Server verification is configured. The secret is not displayed."
                  : "Required for server-side captcha verification."}
              </p>
            </div>
            <InputField
              label="Search Console Verification"
              value={integrations.googleSearchConsoleVerification}
              onChange={(event) =>
                setIntegrationField("googleSearchConsoleVerification", event.target.value)
              }
              placeholder="google-site-verification token"
              disabled={disabled}
            />
            <InputField
              label="Google Merchant Verification"
              value={integrations.googleMerchantVerification}
              onChange={(event) => setIntegrationField("googleMerchantVerification", event.target.value)}
              placeholder="google-site-verification token"
              disabled={disabled}
            />
            <InputField
              label="Bing Verification"
              value={integrations.bingSiteVerification}
              onChange={(event) => setIntegrationField("bingSiteVerification", event.target.value)}
              placeholder="msvalidate.01 token"
              disabled={disabled}
            />
            <InputField
              label="Facebook Domain Verification"
              value={integrations.facebookDomainVerification}
              onChange={(event) =>
                setIntegrationField("facebookDomainVerification", event.target.value)
              }
              placeholder="facebook-domain-verification token"
              disabled={disabled}
            />
          </div>

          <div className="mt-4 space-y-4">
            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-700">
                Additional Third-Party Script URLs (one per line)
              </span>
              <textarea
                rows={4}
                value={scriptUrlsText}
                onChange={(event) => setScriptUrlsText(event.target.value)}
                disabled={disabled}
                placeholder="https://cdn.trustindex.io/loader.js"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-700">
                Custom Head Inline Script (optional)
              </span>
              <textarea
                rows={4}
                value={integrations.customInlineHeadScript}
                onChange={(event) => setIntegrationField("customInlineHeadScript", event.target.value)}
                disabled={disabled}
                placeholder="window.dataLayer = window.dataLayer || [];"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-700">
                Custom Body Inline Script (optional)
              </span>
              <textarea
                rows={4}
                value={integrations.customInlineBodyScript}
                onChange={(event) => setIntegrationField("customInlineBodyScript", event.target.value)}
                disabled={disabled}
                placeholder="console.log('custom tracking loaded');"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </label>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            {hasAnyIntegrationValue
              ? "Tracking scripts are configured and will be loaded on frontend pages."
              : "No tracking scripts are configured yet."}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <label className="mb-2 block text-sm font-medium text-slate-700">
            robots.txt content
          </label>
          <textarea
            rows={16}
            value={robotsContent}
            onChange={(event) => setRobotsContent(event.target.value)}
            disabled={disabled}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:cursor-not-allowed disabled:opacity-60"
          />

          <div className="mt-4">
            <button
              type="submit"
              disabled={disabled}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save SEO Settings"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
