"use client";

import { useEffect, useMemo, useState } from "react";
import HappyCustomersFeedClient from "@/components/public/home/HappyCustomersFeedClient";

export default function HappyCustomersSectionClient({ priorityCity = "" }) {
  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [profileUrl, setProfileUrl] = useState("https://www.instagram.com/laptopexprime/");
  const [sectionTitle, setSectionTitle] = useState("#HappyCustomers");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadSection() {
      setIsLoading(true);

      try {
        const feedParams = new URLSearchParams({ limit: "8", offset: "0" });
        if (priorityCity) {
          feedParams.set("priorityCity", priorityCity);
        }

        const [feedResponse, settingsResponse] = await Promise.all([
          fetch(`/api/instagram-feed?${feedParams.toString()}`, { method: "GET", cache: "no-store" }),
          fetch("/api/settings/shared-modules", { method: "GET", cache: "no-store" }),
        ]);

        const feedPayload = await feedResponse.json().catch(() => ({}));
        const settingsPayload = await settingsResponse.json().catch(() => ({}));
        if (cancelled) {
          return;
        }

        setItems(Array.isArray(feedPayload?.items) ? feedPayload.items : []);
        setHasMore(Boolean(feedPayload?.hasMore));
        setProfileUrl(
          String(feedPayload?.profileUrl || "https://www.instagram.com/laptopexprime/").trim(),
        );
        setSectionTitle(
          String(settingsPayload?.settings?.happyCustomersTitle || "#HappyCustomers").trim() ||
            "#HappyCustomers",
        );
      } catch {
        if (cancelled) {
          return;
        }
        setItems([]);
        setHasMore(false);
        setProfileUrl("https://www.instagram.com/laptopexprime/");
        setSectionTitle("#HappyCustomers");
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadSection();
    return () => {
      cancelled = true;
    };
  }, [priorityCity]);

  const schemaItems = useMemo(
    () =>
      items
        .filter((item) => item?.imageUrl)
        .slice(0, 8)
        .map((item) => ({
          "@type": "ImageObject",
          contentUrl: item.fullImageUrl || item.imageUrl,
          thumbnailUrl: item.imageUrl,
          caption: item.caption || "",
          description: item.caption || item.altText || "",
          representativeOfPage: true,
        })),
    [items],
  );

  const schemaPayload = useMemo(
    () => ({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: sectionTitle,
      itemListElement: schemaItems.map((schemaItem, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: schemaItem,
      })),
    }),
    [schemaItems, sectionTitle],
  );

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px]">
        <div className="text-center">
          <h3 className="text-[26px] font-bold leading-tight text-black">{sectionTitle}</h3>
          <div className="mx-auto lp-section-underline" />
        </div>

        {isLoading ? (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`happy-customers-skeleton-${index + 1}`}
                className="h-[280px] w-full rounded-[4px] bg-slate-200"
              />
            ))}
          </div>
        ) : (
          <HappyCustomersFeedClient
            initialItems={items}
            initialHasMore={hasMore}
            profileUrl={profileUrl}
            priorityCity={priorityCity}
          />
        )}

        {!isLoading && schemaItems.length > 0 ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaPayload) }}
          />
        ) : null}
      </div>
    </section>
  );
}
