"use client";

import dynamic from "next/dynamic";

const HappyCustomersSectionClient = dynamic(
  () => import("@/components/public/home/HappyCustomersSectionClient"),
  {
    ssr: false,
    loading: () => null,
  },
);

export default function LazyHappyCustomersSection(props) {
  return <HappyCustomersSectionClient {...props} />;
}
