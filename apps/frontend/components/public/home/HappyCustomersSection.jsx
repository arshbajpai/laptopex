import { fetchFromApi } from "@/utils/serverApi";
import HappyCustomersFeedClient from "@/components/public/home/HappyCustomersFeedClient";

export default async function HappyCustomersSection({ priorityCity = "" } = {}) {
  const feedParams = new URLSearchParams({ limit: "8", offset: "0" });
  if (priorityCity) {
    feedParams.set("priorityCity", priorityCity);
  }

  const [response, settingsPayload] = await Promise.all([
    fetchFromApi(`/api/instagram-feed?${feedParams.toString()}`),
    fetchFromApi("/api/settings/shared-modules"),
  ]);
  const items = Array.isArray(response?.items) ? response.items : [];
  const hasMore = Boolean(response?.hasMore);
  const profileUrl = response?.profileUrl || "https://www.instagram.com/laptopexprime/";
  const sectionTitle = settingsPayload?.settings?.happyCustomersTitle || "#HappyCustomers";
  const schemaItems = items
    .filter((item) => item?.imageUrl)
    .slice(0, 8)
    .map((item) => ({
      "@type": "ImageObject",
      contentUrl: item.fullImageUrl || item.imageUrl,
      thumbnailUrl: item.imageUrl,
      caption: item.caption || "",
      description: item.caption || item.altText || "",
      representativeOfPage: true,
    }));
  const schemaPayload = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: sectionTitle,
    itemListElement: schemaItems.map((schemaItem, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: schemaItem,
    })),
  };

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px]">
        <div className="text-center">
          <h3 className="text-[26px] font-bold leading-tight text-black">{sectionTitle}</h3>
          <div className="mx-auto lp-section-underline" />
        </div>

        <HappyCustomersFeedClient
          initialItems={items}
          initialHasMore={hasMore}
          profileUrl={profileUrl}
          priorityCity={priorityCity}
        />
        {schemaItems.length > 0 ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaPayload) }}
          />
        ) : null}
      </div>
    </section>
  );
}
