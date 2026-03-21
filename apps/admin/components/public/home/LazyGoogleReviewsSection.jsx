"use client";

import dynamic from "next/dynamic";

const GoogleReviewsSectionClient = dynamic(
  () => import("@/components/public/home/GoogleReviewsSectionClient"),
  {
    ssr: false,
    loading: () => null,
  },
);

export default function LazyGoogleReviewsSection(props) {
  return <GoogleReviewsSectionClient {...props} />;
}
