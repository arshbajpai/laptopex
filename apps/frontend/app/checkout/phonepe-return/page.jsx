import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import PhonePeReturnClient from "@/components/public/checkout/PhonePeReturnClient";

export const dynamic = "force-dynamic";

export default function PhonePeReturnPage() {
  return (
    <>
      <WebsiteHeader />
      <PhonePeReturnClient />
      <WebsiteFooter />
    </>
  );
}
