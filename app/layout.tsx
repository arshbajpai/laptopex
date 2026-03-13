import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import LeadCapturePopup from "@/components/public/popup/LeadCapturePopup";
import FloatingLeadActions from "@/components/public/layout/FloatingLeadActions";
import WhatsAppLeadClient from "@/components/public/whatsapp/WhatsAppLeadClient";
import PublicTrackingClientShell from "@/components/public/layout/PublicTrackingClientShell";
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

const lato = localFont({
  src: [
    {
      path: "./fonts/lato/Lato-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/lato/Lato-Bold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "./fonts/lato/Lato-Black.ttf",
      weight: "900",
      style: "normal",
    },
  ],
  variable: "--font-lato",
  display: "swap",
});

const FONT_AWESOME_STYLESHEET_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css";

function addVersionToUrl(url: string, version: string) {
  if (!version) {
    return url;
  }
  return `${url}${url.includes("?") ? "&" : "?"}v=${version}`;
}

async function getSeoIntegrations() {
  try {
    await connectToDatabase();
    const settings = await SeoSettings.findOne({}).sort({ updatedAt: -1 }).lean();
    return normalizeSeoIntegrations(settings?.integrations);
  } catch {
    return getDefaultSeoIntegrations();
  }
}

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

async function getHeaderFavicon() {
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
}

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
  const requiresGoogleOrigin =
    Boolean(integrations.googleTagManagerId) ||
    Boolean(integrations.googleAnalyticsId) ||
    Boolean(integrations.googleAdsId) ||
    Boolean(integrations.recaptchaSiteKey);
  const requiresJqueryOrigin =
    Boolean(integrations.googleTagManagerId) ||
    Boolean(integrations.customInlineBodyScript) ||
    integrations.customScriptUrls.length > 0;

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
        <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="//cdnjs.cloudflare.com" />
        <link rel="preconnect" href="https://in-maa-1.linodeobjects.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="//in-maa-1.linodeobjects.com" />
        {requiresGoogleOrigin ? (
          <>
            <link rel="preconnect" href="https://www.google.com" crossOrigin="anonymous" />
            <link rel="dns-prefetch" href="//www.google.com" />
            <link rel="preconnect" href="https://www.googletagmanager.com" crossOrigin="anonymous" />
            <link rel="dns-prefetch" href="//www.googletagmanager.com" />
          </>
        ) : null}
        {requiresJqueryOrigin ? (
          <>
            <link rel="preconnect" href="https://code.jquery.com" crossOrigin="anonymous" />
            <link rel="dns-prefetch" href="//code.jquery.com" />
          </>
        ) : null}
        <link
          rel="preload"
          href={FONT_AWESOME_STYLESHEET_URL}
          as="style"
          crossOrigin="anonymous"
        />
        <script
          id="laptopex-font-awesome-loader"
          dangerouslySetInnerHTML={{
            __html: `(function(){var href=${JSON.stringify(
              FONT_AWESOME_STYLESHEET_URL,
            )};function load(){if(document.querySelector('link[data-laptopex-font-awesome=\"1\"]')){return;}var link=document.createElement('link');link.rel='stylesheet';link.href=href;link.crossOrigin='anonymous';link.setAttribute('data-laptopex-font-awesome','1');document.head.appendChild(link);}if(window.requestAnimationFrame){window.requestAnimationFrame(function(){window.requestAnimationFrame(load);});}else{window.setTimeout(load,0);}})();`,
          }}
        />
        <noscript>
          <link
            rel="stylesheet"
            href={FONT_AWESOME_STYLESHEET_URL}
            crossOrigin="anonymous"
          />
        </noscript>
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
          <PublicTrackingClientShell queueTrackingEnabled={queueTrackingEnabled} />
          {trackingBootstrapScript ? (
            <script
              id="laptopex-seo-tracking-bootstrap"
              dangerouslySetInnerHTML={{ __html: trackingBootstrapScript }}
            />
          ) : null}
          <WhatsAppLeadClient />
          <FloatingLeadActions />
          <LeadCapturePopup />
        </PublicAdminEditProvider>
      </body>
    </html>
  );
}
