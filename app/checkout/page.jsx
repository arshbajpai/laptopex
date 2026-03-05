import CartPageClient from "@/components/public/cart/CartPageClient";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Checkout | LaptopEx",
  description: "Complete your order for refurbished laptops with secure checkout.",
};

export default function CheckoutPage() {
  return (
    <>
      <WebsiteHeader />
      <CartPageClient />
      <WebsiteFooter />
    </>
  );
}
