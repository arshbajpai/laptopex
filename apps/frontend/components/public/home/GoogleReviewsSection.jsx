import Image from "next/image";
import { fetchFromApi } from "@/utils/serverApi";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";
import GoogleReviewsCarouselClient from "@/components/public/home/GoogleReviewsCarouselClient";

export default async function GoogleReviewsSection() {
  const payload = await fetchFromApi("/api/google-reviews?limit=8&placement=home");
  const reviews = Array.isArray(payload?.reviews) ? payload.reviews : [];
  const subtitle =
    payload?.reviewSubtitle ||
    "Customer reviews are our strength: Discover our legacy of success today.";
  const writeReviewUrl = payload?.writeReviewUrlOverride || payload?.pageDetails?.writeReviewUrl;
  const reviewLogoUrl =
    payload?.reviewLogoUrl ||
    "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/google-review-logo.webp";

  if (reviews.length === 0) {
    return null;
  }

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px] rounded-2xl border border-[#d6c07a] bg-[#ead585] px-6 py-10 shadow-[0_10px_30px_rgba(0,0,0,0.06)] md:px-8">
        <div className="text-center">
          <Image
            src={reviewLogoUrl}
            alt="Google Reviews"
            width={940}
            height={387}
            sizes="210px"
            unoptimized={!canUseNextImageOptimization(reviewLogoUrl)}
            className="mx-auto h-auto w-[210px] object-contain"
            loading="lazy"
          />
          <p className="mt-6 text-center text-[20px] font-normal leading-[1.4] text-slate-900">
            {subtitle}
          </p>
        </div>

        <GoogleReviewsCarouselClient
          reviews={reviews}
          writeReviewUrl={writeReviewUrl}
        />
      </div>
    </section>
  );
}
