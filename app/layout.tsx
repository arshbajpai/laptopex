import type { Metadata } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import "./globals.css";
import LeadCapturePopup from "@/components/public/popup/LeadCapturePopup";
import FloatingLeadActions from "@/components/public/layout/FloatingLeadActions";
import WhatsAppLeadClient from "@/components/public/whatsapp/WhatsAppLeadClient";
import VisitorTrackingClient from "@/components/public/tracking/VisitorTrackingClient";
import QueueEventTrackingClient from "@/components/public/tracking/QueueEventTrackingClient";
import connectToDatabase from "@/lib/mongodb";
import SeoSettings from "@/models/SeoSettings";
import Settings from "@/models/Settings";
import { DEFAULT_HEADER_FAVICON_URL } from "@/config/header-settings-defaults";
import {
  buildTrackingBootstrapScript,
  getDefaultSeoIntegrations,
  normalizeSeoIntegrations,
} from "@/utils/seoIntegrations";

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
  const faviconUrl = await getHeaderFavicon();

  return {
    title: "LaptopEx",
    description: "Refurbished and second hand business laptops with warranty.",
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

  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css"
        />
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
        {integrations.customInlineHeadScript ? (
          <script
            id="laptopex-custom-inline-head-script"
            dangerouslySetInnerHTML={{ __html: integrations.customInlineHeadScript }}
          />
        ) : null}
      </head>
      <body className={`${lato.variable} antialiased`}>
        {children}
        <Suspense fallback={null}>
          {queueTrackingEnabled ? <QueueEventTrackingClient /> : <VisitorTrackingClient />}
        </Suspense>
        {trackingBootstrapScript ? (
          <script
            id="laptopex-seo-tracking-bootstrap"
            dangerouslySetInnerHTML={{ __html: trackingBootstrapScript }}
          />
        ) : null}
        <WhatsAppLeadClient />
        <FloatingLeadActions />
        <LeadCapturePopup />
      </body>
    </html>
  );
}
