import { fetchFromApi } from "@/utils/serverApi";
import HappyCustomersFeedClient from "@/components/public/home/HappyCustomersFeedClient";

export default async function BangaloreHappyCustomersSection({
  priorityCity = "",
  profileCtaLabel = "",
  profileCtaIcon = false,
} = {}) {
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
    <section id="happy-customers" className="bg-slate-50 px-4 py-10 md:py-12">
      <div className="mx-auto max-w-[1240px]">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-black md:text-[26px]">{sectionTitle}</h2>
          <div className="mx-auto mt-3 h-1 w-20 rounded-full bg-[#ff9800]" />
        </div>

        <HappyCustomersFeedClient
          initialItems={items}
          initialHasMore={hasMore}
          profileUrl={profileUrl}
          priorityCity={priorityCity}
          // Empty falls through to the client component's own default label.
          profileCtaLabel={profileCtaLabel || undefined}
          profileCtaIcon={profileCtaIcon}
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
