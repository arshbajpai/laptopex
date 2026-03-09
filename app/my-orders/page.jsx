import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import MyOrdersClient from "@/components/public/account/MyOrdersClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Orders | LaptopEx",
  description: "Track your LaptopEx orders and payment status.",
};

export default function MyOrdersPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <MyOrdersClient />
      </main>
      <WebsiteFooter />
    </>
  );
}

