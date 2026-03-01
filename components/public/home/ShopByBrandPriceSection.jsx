import Link from "next/link";
import { SHOP_BY_BRAND_ITEMS, SHOP_BY_PRICE_ITEMS } from "@/config/website-static-content";
import { fetchFromApi } from "@/utils/serverApi";

export default async function ShopByBrandPriceSection() {
  const payload = await fetchFromApi("/api/settings/shared-modules");
  const settings = payload?.settings || {};
  const brandTitle = settings?.shopByBrandTitle || "Shop By Brand";
  const priceTitle = settings?.shopByPriceTitle || "Shop By Price";
  const brandItems =
    Array.isArray(settings?.shopByBrandItems) && settings.shopByBrandItems.length > 0
      ? settings.shopByBrandItems
      : SHOP_BY_BRAND_ITEMS;
  const priceItems =
    Array.isArray(settings?.shopByPriceItems) && settings.shopByPriceItems.length > 0
      ? settings.shopByPriceItems
      : SHOP_BY_PRICE_ITEMS;

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px]">
        <h3 className="text-center text-[26px] font-bold leading-tight text-black md:text-[30px]">
          {brandTitle}
        </h3>

        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {brandItems.map((item) => (
            <Link
              key={`${item.href}-${item.title}`}
              href={item.href}
              className="group rounded-[12px] border border-[#d5d5d5] bg-[#f4f4f4] p-6 text-center shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition hover:-translate-y-[2px] hover:shadow-[0_12px_24px_rgba(0,0,0,0.08)]"
            >
              <img
                src={item.image}
                alt={item.alt}
                className="mx-auto h-[170px] w-auto object-contain"
                loading="lazy"
              />
              <p className="mt-4 text-[18px] font-normal text-[#333333]">{item.title}</p>
            </Link>
          ))}
        </div>

        <div className="my-8 border-t border-[#cecece]" />

        <h3 className="text-center text-[26px] font-bold leading-tight text-black md:text-[30px]">
          {priceTitle}
        </h3>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          {priceItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-12 min-w-[220px] items-center justify-center rounded-full border border-[#f2b500] bg-transparent px-6 py-3 text-[18px] font-normal text-[#444444] transition hover:bg-[#fff4cf]"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
