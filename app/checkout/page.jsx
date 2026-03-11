import CartPageClient from "@/components/public/cart/CartPageClient";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import { resolveCanonicalUrl } from "@/utils/seo";
import { generateCheckoutSchema } from "@/utils/secondaryPageStructuredData";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Checkout | LaptopEx",
  description: "Complete your order for refurbished laptops with secure checkout.",
};

export default function CheckoutPage() {
  const checkoutSchema = generateCheckoutSchema({
    pageUrl: resolveCanonicalUrl({ pathname: "/checkout" }),
  });

  return (
    <>
      <script
        id="laptopex-checkout-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(checkoutSchema) }}
      />
      <WebsiteHeader />
      <CartPageClient />
      <WebsiteFooter />
    </>
  );
}
