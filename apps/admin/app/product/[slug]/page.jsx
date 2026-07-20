import { redirect } from "next/navigation";
import { buildStorefrontUrl } from "@/utils/siteBaseUrl";

export default function AdminProductSlugRedirectPage({ params }) {
  const slug = String(params?.slug || "").trim();
  redirect(buildStorefrontUrl(slug ? `/product/${slug}` : "/store"));
}
