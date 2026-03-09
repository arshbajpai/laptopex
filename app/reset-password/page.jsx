import { Suspense } from "react";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import ResetPasswordClient from "@/components/public/auth/ResetPasswordClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reset Password | LaptopEx",
  description: "Reset your LaptopEx account password.",
};

export default function ResetPasswordPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <Suspense fallback={<p className="text-sm text-slate-600">Loading...</p>}>
          <ResetPasswordClient />
        </Suspense>
      </main>
      <WebsiteFooter />
    </>
  );
}

