import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import MyAccountClient from "@/components/public/account/MyAccountClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Account | LaptopEx",
  description: "Manage your LaptopEx profile details.",
};

export default function MyAccountPage() {
  return (
    <>
      <WebsiteHeader />
      <main className="mx-auto max-w-[960px] px-4 pb-12 pt-24 md:pt-28">
        <MyAccountClient />
      </main>
      <WebsiteFooter />
    </>
  );
}

