"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SectionHeading from "@/components/public/common/SectionHeading";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";
import InlineProductDataSetControls from "@/components/public/home/InlineProductDataSetControls";
import FaIcon from "@/components/shared/FaIcon";

function formatPrice(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return "0.00";
  }

  return amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function ProductDataSetGridSectionClient({
  dataSetSlug,
  title,
  description = "",
  limit = 8,
  inlineEdit = null,
  titleInline = null,
  descriptionInline = null,
  dataSetInline = null,
  limitInline = null,
}) {
  const [products, setProducts] = useState([]);
  const [dataSetName, setDataSetName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const safeLimit = useMemo(
    () => (Number.isFinite(Number(limit)) ? Math.min(Math.max(Number(limit), 1), 20) : 8),
    [limit],
  );

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      if (!dataSetSlug) {
        setProducts([]);
        setDataSetName("");
        setIsLoading(false);
        return;
      }

      setIsLoading(true);

      try {
        const primaryResponse = await fetch(
          `/api/product-datasets/${encodeURIComponent(dataSetSlug)}?limit=${safeLimit}`,
          {
            method: "GET",
            cache: "no-store",
          },
        );
        const primaryPayload = await primaryResponse.json().catch(() => ({}));
        const datasetProducts = Array.isArray(primaryPayload?.products) ? primaryPayload.products : [];
        const selectedIds = new Set(datasetProducts.map((item) => String(item?._id || "")));
        const baseDataSetName = String(primaryPayload?.dataSet?.name || "").trim();
        let mergedProducts = [...datasetProducts];

        if (mergedProducts.length < safeLimit) {
          const fallbackResponse = await fetch(
            `/api/products?limit=${Math.min(safeLimit * 3, 50)}&sort=newest&fields=card`,
            {
              method: "GET",
              cache: "no-store",
            },
          );
          const fallbackPayload = await fallbackResponse.json().catch(() => ({}));
          const fallbackProducts = Array.isArray(fallbackPayload?.products)
            ? fallbackPayload.products
            : [];

          for (const fallbackProduct of fallbackProducts) {
            const id = String(fallbackProduct?._id || "");
            if (!id || selectedIds.has(id)) {
              continue;
            }
            selectedIds.add(id);
            mergedProducts.push(fallbackProduct);
            if (mergedProducts.length >= safeLimit) {
              break;
            }
          }
        }

        if (cancelled) {
          return;
        }

        setDataSetName(baseDataSetName);
        setProducts(mergedProducts.slice(0, safeLimit));
      } catch {
        if (cancelled) {
          return;
        }
        setDataSetName("");
        setProducts([]);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadProducts();
    return () => {
      cancelled = true;
    };
  }, [dataSetSlug, safeLimit]);

  if (!dataSetSlug) {
    return null;
  }

  if (!isLoading && products.length === 0) {
    return null;
  }

  const resourceType = inlineEdit?.resourceType || "city-page";
  const resourceId = inlineEdit?.resourceId || inlineEdit?.cityPageId || "";
  const inlineEnabled = Boolean(
    inlineEdit?.enabled && (resourceType === "home-page" ? true : Boolean(resourceId)),
  );
  const skeletonCount = Math.min(Math.max(safeLimit, 1), 4);

  return (
    <section className="bg-white px-4 py-10 font-['Lato',sans-serif]">
      <div className="mx-auto max-w-[1200px]">
        <InlineProductDataSetControls
          dataSetSlug={dataSetSlug}
          limit={safeLimit}
          resourceType={resourceType}
          resourceId={resourceId}
          enabled={inlineEnabled}
          dataSetInline={dataSetInline}
          limitInline={limitInline}
        />

        <SectionHeading
          title={
            inlineEnabled && titleInline?.path ? (
              <CityInlineEditableText
                as="span"
                value={title || dataSetName || "Products"}
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={titleInline.scope || "content"}
                path={titleInline.path}
                modalTitle={titleInline.modalTitle || "Edit section heading"}
                modalMultiline={false}
              />
            ) : (
              title || dataSetName || "Products"
            )
          }
          as="h2"
          align="center"
          titleClassName="text-center text-[26px] font-bold leading-tight text-black md:text-[30px]"
        />
        {description ? (
          inlineEnabled && descriptionInline?.path ? (
            <CityInlineEditableText
              as="p"
              value={description}
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={descriptionInline.scope || "content"}
              path={descriptionInline.path}
              modalTitle={descriptionInline.modalTitle || "Edit section description"}
              modalRows={descriptionInline.modalRows || 5}
              className="mx-auto mt-4 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]"
            />
          ) : (
            <p className="mx-auto mt-4 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]">
              {description}
            </p>
          )
        ) : null}

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {isLoading && products.length === 0
            ? Array.from({ length: skeletonCount }).map((_, index) => (
                <div
                  key={`dataset-grid-skeleton-${index + 1}`}
                  className="rounded-[10px] border border-[#e3e6eb] bg-white p-5"
                >
                  <div className="h-[192px] w-full rounded-[6px] bg-slate-100" />
                  <div className="mt-3 h-7 w-36 rounded bg-slate-100" />
                  <div className="mt-3 h-5 w-full rounded bg-slate-100" />
                  <div className="mt-2 h-5 w-24 rounded bg-slate-100" />
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="h-10 rounded-md bg-slate-100" />
                    <div className="h-10 rounded-md bg-slate-100" />
                  </div>
                </div>
              ))
            : products.map((product, index) => {
                const comparePrice = Number(product.comparePrice);
                const basePrice = Number(product.basePrice);
                const showCompare = Number.isFinite(comparePrice) && comparePrice > basePrice;
                const primaryImage = product.images?.[0] || "";
                const secondaryImage = product.images?.[1] || primaryImage;
                const hasHoverImage = Boolean(secondaryImage && secondaryImage !== primaryImage);
                const primaryImageUnoptimized = !canUseNextImageOptimization(primaryImage);
                const secondaryImageUnoptimized = !canUseNextImageOptimization(secondaryImage);
                const resolvedWarrantyLabel =
                  product.warrantyLabel || getProductWarrantyLabel(product, "3 Year Warranty");

                return (
                  <article
                    key={String(product?._id || product?.slug || `product-${index + 1}`)}
                    className="group rounded-[10px] border border-[#e3e6eb] bg-white p-5 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(0,0,0,0.10)]"
                  >
                    <Link href={`/product/${product.slug}`} className="block">
                      {primaryImage ? (
                        <div className="relative mx-auto h-[236px] w-full max-w-[286px] overflow-hidden rounded-[6px] bg-white sm:h-[184px] sm:max-w-[235px] lg:h-[192px] lg:max-w-[245px]">
                          <Image
                            src={primaryImage}
                            alt={product.title}
                            fill
                            sizes="(max-width: 640px) 286px, (max-width: 1024px) 235px, 245px"
                            unoptimized={primaryImageUnoptimized}
                            className={`absolute inset-0 h-full w-full object-contain object-bottom transition-all duration-300 scale-[1.19] translate-y-2 sm:translate-y-2 sm:scale-[1.08] lg:translate-y-3 lg:scale-[1.12] ${
                              hasHoverImage ? "group-hover:opacity-0" : ""
                            }`}
                          />
                          {hasHoverImage ? (
                            <Image
                              src={secondaryImage}
                              alt={`${product.title} alternate image`}
                              fill
                              sizes="(max-width: 640px) 286px, (max-width: 1024px) 235px, 245px"
                              unoptimized={secondaryImageUnoptimized}
                              className="absolute inset-0 h-full w-full object-contain object-bottom opacity-0 transition-all duration-300 group-hover:opacity-100 scale-[1.19] translate-y-2 sm:translate-y-2 sm:scale-[1.08] lg:translate-y-3 lg:scale-[1.12]"
                            />
                          ) : null}
                        </div>
                      ) : (
                        <div className="mx-auto h-[236px] w-full max-w-[286px] rounded bg-slate-100 sm:h-[184px] sm:max-w-[235px] lg:h-[192px] lg:max-w-[245px]" />
                      )}
                    </Link>

                    <div className="mt-2.5 inline-flex items-center justify-center rounded-md border border-[#ff8b2b] px-3 py-1 text-[14px] font-semibold text-[#ff7f00] md:mt-3 md:text-[15px]">
                      <span className="mr-2 text-[13px] text-[#4aa3ff]">&#128737;</span>
                      {resolvedWarrantyLabel}
                    </div>

                    <Link
                      href={`/product/${product.slug}`}
                      className="mt-3 block min-h-[48px] px-[5px] text-[16px] font-semibold leading-[1.4] text-[#222222]"
                    >
                      {product.title}
                    </Link>

                    <div className="mt-2 flex items-center justify-center gap-2 text-[18px] font-semibold leading-[1.3] text-[#222222]">
                      {showCompare ? (
                        <span className="text-[16px] font-normal text-[#989898] line-through">{`\u20B9${formatPrice(comparePrice)}`}</span>
                      ) : null}
                      <span>{`\u20B9${formatPrice(basePrice)}`}</span>
                    </div>

                    <div className="mt-1 text-[18px] leading-none text-[#f39c4a]">
                      {"\u2605".repeat(5)}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <Link
                        href={`/product/${product.slug}`}
                        className="h-10 rounded-md bg-black px-2 py-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#111111]"
                      >
                        Buy Now
                      </Link>
                      <a
                        href={`https://wa.me/919999999999?text=${encodeURIComponent(
                          `Hi LaptopEx, I want details for ${product.title}`,
                        )}`}
                        data-laptopex-whatsapp-link="1"
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 rounded-md bg-[#0a7c3a] px-2 py-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#096a32]"
                      >
                        <FaIcon
                          iconClassName="fa-brands fa-whatsapp"
                          className="mr-1.5"
                          aria-hidden="true"
                        />
                        WhatsApp
                      </a>
                    </div>
                  </article>
                );
              })}
        </div>
      </div>
    </section>
  );
}
