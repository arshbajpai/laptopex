"use client";

import dynamic from "next/dynamic";

const ProductDataSetGridSectionClient = dynamic(
  () => import("@/components/public/home/ProductDataSetGridSectionClient"),
  {
    ssr: false,
    loading: () => null,
  },
);

export default function LazyProductDataSetGridSection(props) {
  return <ProductDataSetGridSectionClient {...props} />;
}
