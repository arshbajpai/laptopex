import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { Lato } from "next/font/google";
import "./globals.css";
import "./fontawesome-lite.css";
import { config } from "@fortawesome/fontawesome-svg-core";
import LeadCapturePopup from "@/components/public/popup/LeadCapturePopup";
import FloatingLeadActions from "@/components/public/layout/FloatingLeadActions";
import WhatsAppLeadClient from "@/components/public/whatsapp/WhatsAppLeadClient";
import CallClickTrackingClient from "@/components/public/call/CallClickTrackingClient";
import PublicTrackingClientShell from "@/components/public/layout/PublicTrackingClientShell";
import RouteChangeTracker from "@/components/public/tracking/RouteChangeTracker";
import DeferredClientMount from "@/components/public/layout/DeferredClientMount";
import { PublicAdminEditProvider } from "@/components/public/admin/PublicAdminEditProvider";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import Settings from "@/models/Settings";
import { DEFAULT_HEADER_FAVICON_URL } from "@/config/header-settings-defaults";
import {
  buildTrackingBootstrapScript,
  getDefaultSeoIntegrations,
  normalizeSeoIntegrations,
} from "@/utils/seoIntegrations";
import { getGlobalSeoDefaults } from "@/utils/globalSeo";
import ConsentNotice from "@/components/public/consent/ConsentNotice";
import { buildConsentModeScript } from "@/utils/consentMode";

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
  preload: false,
});

config.autoAddCss = false;

function addVersionToUrl(url: string, version: string) {
  if (!version) {
    return url;
  }
  return `${url}${url.includes("?") ? "&" : "?"}v=${version}`;
}

const getSeoIntegrations = cache(async function getSeoIntegrationsCached() {
  try {
    await connectToDatabase();
    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();
    return normalizeSeoIntegrations(settings?.integrations);
  } catch {
    return getDefaultSeoIntegrations();
  }
});

function normalizeFaviconUrl(value: unknown) {
  const input = typeof value === "string" ? value.trim() : "";
  if (!input) {
    return DEFAULT_HEADER_FAVICON_URL;
  }

  if (/^https?:\/\//i.test(input) || input.startsWith("/")) {
    return input;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(input)) {
    return `https://${input}`;
  }

  return DEFAULT_HEADER_FAVICON_URL;
}

const getHeaderFavicon = cache(async function getHeaderFaviconCached() {
  try {
    await connectToDatabase();
    const settings = await Settings.findOne({})
      .sort({ updatedAt: -1 })
      .select("headerFavicon updatedAt")
      .lean();
    const iconUrl = normalizeFaviconUrl(settings?.headerFavicon);
    const version =
      settings?.updatedAt ? String(new Date(settings.updatedAt).getTime() || "") : "";
    return addVersionToUrl(iconUrl, version);
  } catch {
    return DEFAULT_HEADER_FAVICON_URL;
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const [faviconUrl, globalDefaults] = await Promise.all([
    getHeaderFavicon(),
    getGlobalSeoDefaults(),
  ]);
  const title = globalDefaults?.defaultMetaTitle || "LaptopEx";
  const description =
    globalDefaults?.defaultMetaDescription ||
    "Refurbished and second hand business laptops with warranty.";
  const ogImage = globalDefaults?.defaultOgImage || "";

  return {
    title,
    description,
    openGraph: {
      title: globalDefaults?.defaultOgTitle || title,
      description: globalDefaults?.defaultOgDescription || description,
      type: "website",
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    icons: {
      icon: [{ url: faviconUrl }],
      shortcut: [{ url: faviconUrl }],
      apple: [{ url: faviconUrl }],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const queueTrackingEnabled = process.env.NEXT_PUBLIC_TRACKING_QUEUE_ENABLED === "true";
  const integrations = await getSeoIntegrations();

  const googleVerificationTokens = Array.from(
    new Set(
      [
        integrations.googleSearchConsoleVerification,
        integrations.googleMerchantVerification,
      ].filter(Boolean),
    ),
  );
  const trackingBootstrapScript = buildTrackingBootstrapScript(integrations);
  const safeInlineHeadScript = integrations.customInlineHeadScript
    ? `(function(){try{var p=(window.location&&window.location.pathname)||"";if(/^\\/admin(\\/|$)/.test(p)){return;} ${integrations.customInlineHeadScript}}catch(_e){}})();`
    : "";

  return (
    <html lang="en">
      <head>
        {/*
          First thing in <head>, ahead of every other script on the page.
          Consent Mode only takes effect if its `default` is already in
          dataLayer when the GTM container initialises, and the container is
          loaded from the bottom of <body> on window.load.
        */}
        <script
          id="laptopex-consent-mode-default"
          dangerouslySetInnerHTML={{ __html: buildConsentModeScript() }}
        />
        <link rel="preconnect" href="https://in-maa-1.linodeobjects.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="//in-maa-1.linodeobjects.com" />
        <link rel="dns-prefetch" href="//www.google.com" />
        <link rel="dns-prefetch" href="//www.googletagmanager.com" />
        <link rel="dns-prefetch" href="//code.jquery.com" />
        {googleVerificationTokens.map((token) => (
          <meta key={`gsv-${token}`} name="google-site-verification" content={token} />
        ))}
        {integrations.bingSiteVerification ? (
          <meta name="msvalidate.01" content={integrations.bingSiteVerification} />
        ) : null}
        {integrations.facebookDomainVerification ? (
          <meta
            name="facebook-domain-verification"
            content={integrations.facebookDomainVerification}
          />
        ) : null}
        {integrations.recaptchaSiteKey ? (
          <meta
            name="laptopex-recaptcha-site-key"
            content={integrations.recaptchaSiteKey}
          />
        ) : null}
        {integrations.recaptchaSiteKey ? (
          <script
            id="laptopex-recaptcha-runtime-key"
            dangerouslySetInnerHTML={{
              __html: `window.__laptopexRecaptchaSiteKey = ${JSON.stringify(
                integrations.recaptchaSiteKey,
              )};`,
            }}
          />
        ) : null}
        {safeInlineHeadScript ? (
          <script
            id="laptopex-custom-inline-head-script"
            dangerouslySetInnerHTML={{ __html: safeInlineHeadScript }}
          />
        ) : null}
      </head>
      <body className={`${lato.variable} antialiased`}>
        <PublicAdminEditProvider>
          {children}
          <DeferredClientMount delayMs={1600}>
            <PublicTrackingClientShell queueTrackingEnabled={queueTrackingEnabled} />
          </DeferredClientMount>
          {trackingBootstrapScript ? (
            <script
              id="laptopex-seo-tracking-bootstrap"
              dangerouslySetInnerHTML={{ __html: trackingBootstrapScript }}
            />
          ) : null}
          {/* useSearchParams needs a boundary or every static page deopts to CSR. */}
          <Suspense fallback={null}>
            <RouteChangeTracker />
          </Suspense>
          <WhatsAppLeadClient />
          <CallClickTrackingClient />
          <DeferredClientMount delayMs={1200}>
            <FloatingLeadActions />
          </DeferredClientMount>
          <LeadCapturePopup />
          <ConsentNotice />
        </PublicAdminEditProvider>
      </body>
    </html>
  );
}
