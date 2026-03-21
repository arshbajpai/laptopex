import Laptopex404Page from "@/components/public/layout/Laptopex404Page";

export const metadata = {
  title: "410 - Page Removed Permanently | LaptopEx",
  robots: {
    index: false,
    follow: false,
  },
};

export default function GoneUiPage() {
  return (
    <Laptopex404Page
      code="410"
      heading={"410 \u2013 Page Removed Permanently"}
      subText="This page has been permanently removed and is no longer available."
      searchInputId="laptopex-410-search"
    />
  );
}
