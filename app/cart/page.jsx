import CartPageClient from "@/components/public/cart/CartPageClient";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cart | LaptopEx",
  description: "Review selected refurbished laptops and place your order.",
};

export default function CartPage() {
  return (
    <>
      <WebsiteHeader />
      <CartPageClient />
      <WebsiteFooter />
    </>
  );
}

