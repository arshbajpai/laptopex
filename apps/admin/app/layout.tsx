import type { Metadata } from "next";
import { Lato } from "next/font/google";
import { config } from "@fortawesome/fontawesome-svg-core";
import "./globals.css";
import "./fontawesome-lite.css";

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
  preload: false,
});

config.autoAddCss = false;

export const metadata: Metadata = {
  title: "LaptopEx Admin",
  description: "LaptopEx admin dashboard",
  icons: {
    icon: [{ url: "/favicon-laptopex.webp" }],
    shortcut: [{ url: "/favicon-laptopex.webp" }],
    apple: [{ url: "/favicon-laptopex.webp" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${lato.variable} bg-slate-100 antialiased`}>{children}</body>
    </html>
  );
}
