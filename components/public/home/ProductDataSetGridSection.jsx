import Image from "next/image";
import Link from "next/link";
import SectionHeading from "@/components/public/common/SectionHeading";
import { fetchFromApi } from "@/utils/serverApi";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";
import {
  CityInlineEditableSelect,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";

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

export default async function ProductDataSetGridSection({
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
  if (!dataSetSlug) {
    return null;
  }

  const resourceType = inlineEdit?.resourceType || "city-page";
  const resourceId = inlineEdit?.resourceId || inlineEdit?.cityPageId || "";
  const inlineEnabled = Boolean(
    inlineEdit?.enabled && (resourceType === "home-page" ? true : Boolean(resourceId)),
  );
  const safeLimit = Number.isFinite(Number(limit)) ? Math.min(Math.max(Number(limit), 1), 20) : 8;
  const response = await fetchFromApi(`/api/product-datasets/${dataSetSlug}?limit=${safeLimit}`);
  let dataSetOptions = [];
  if (inlineEnabled && dataSetInline?.path) {
    const dataSetListResponse = await fetchFromApi("/api/product-datasets");
    dataSetOptions = Array.isArray(dataSetListResponse?.dataSets)
      ? dataSetListResponse.dataSets
          .map((item) => ({
            value: String(item?.slug || ""),
            label: `${String(item?.name || "").trim() || "Untitled"} (${String(item?.slug || "").trim()})`,
          }))
          .filter((item) => item.value)
      : [];
  }

  const limitOptions = [4, 6, 8, 10, 12, 16, 20].map((value) => ({
    value,
    label: `${value} Products`,
  }));
  const dataSetProducts = Array.isArray(response?.products) ? response.products : [];
  const selectedIds = new Set(dataSetProducts.map((item) => String(item?._id || "")));

  let products = [...dataSetProducts];
  if (response && products.length < safeLimit) {
    const fallbackResponse = await fetchFromApi(
      `/api/products?limit=${Math.min(safeLimit * 3, 50)}&sort=newest`,
    );
    const fallbackProducts = Array.isArray(fallbackResponse?.products)
      ? fallbackResponse.products
      : [];

    for (const fallbackProduct of fallbackProducts) {
      const id = String(fallbackProduct?._id || "");
      if (!id || selectedIds.has(id)) {
        continue;
      }
      selectedIds.add(id);
      products.push(fallbackProduct);
      if (products.length >= safeLimit) {
        break;
      }
    }
  }

  products = products.slice(0, safeLimit);
  if (products.length === 0) {
    return null;
  }

  return (
    <section className="bg-white px-4 py-10 font-['Lato',sans-serif]">
      <div className="mx-auto max-w-[1200px]">
        {inlineEnabled && (dataSetInline?.path || limitInline?.path) ? (
          <div className="mb-3 flex flex-wrap items-center justify-end gap-3">
            {dataSetInline?.path ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Product Data Set:
                </span>
                <CityInlineEditableSelect
                  value={dataSetSlug}
                  cityPageId={resourceId}
                  resourceType={resourceType}
                  resourceId={resourceId}
                  enabled={inlineEnabled}
                  scope={dataSetInline.scope || "datasets"}
                  path={dataSetInline.path}
                  options={
                    dataSetOptions.length > 0
                      ? dataSetOptions
                      : [{ value: dataSetSlug, label: dataSetSlug }]
                  }
                  modalTitle={dataSetInline.modalTitle || "Select product data set"}
                  className="rounded bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-800"
                  wrapperClassName="inline-block align-middle"
                  reloadOnSave
                />
              </div>
            ) : null}

            {limitInline?.path ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Product Limit:
                </span>
                <CityInlineEditableSelect
                  value={safeLimit}
                  cityPageId={resourceId}
                  resourceType={resourceType}
                  resourceId={resourceId}
                  enabled={inlineEnabled}
                  scope={limitInline.scope || "content"}
                  path={limitInline.path}
                  options={limitOptions}
                  valueType="number"
                  modalTitle={limitInline.modalTitle || "Select number of products to show"}
                  className="rounded bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-800"
                  wrapperClassName="inline-block align-middle"
                  reloadOnSave
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <SectionHeading
          title={
            inlineEnabled && titleInline?.path ? (
              <CityInlineEditableText
                as="span"
                value={title || response?.dataSet?.name || "Products"}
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
              title || response?.dataSet?.name || "Products"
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
          {products.map((product) => {
              const comparePrice = Number(product.comparePrice);
              const basePrice = Number(product.basePrice);
              const showCompare = Number.isFinite(comparePrice) && comparePrice > basePrice;
              const primaryImage = product.images?.[0] || "";
              const secondaryImage = product.images?.[1] || primaryImage;
              const hasHoverImage = Boolean(secondaryImage && secondaryImage !== primaryImage);
              const primaryImageUnoptimized = !canUseNextImageOptimization(primaryImage);
              const secondaryImageUnoptimized = !canUseNextImageOptimization(secondaryImage);
              const resolvedWarrantyLabel = getProductWarrantyLabel(product, "3 Year Warranty");

              return (
                <article
                  key={product._id}
                  className="group rounded-[10px] border border-[#e3e6eb] bg-white p-5 text-center transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(0,0,0,0.10)]"
                >
                  <Link href={`/product/${product.slug}`} className="block">
                    {primaryImage ? (
                      <div className="relative mx-auto h-[228px] w-full max-w-[270px] overflow-hidden rounded-[6px] bg-white sm:h-[190px] sm:max-w-[235px] lg:h-[210px] lg:max-w-[245px]">
                        <Image
                          src={primaryImage}
                          alt={product.title}
                          fill
                          sizes="(max-width: 640px) 270px, (max-width: 1024px) 235px, 245px"
                          unoptimized={primaryImageUnoptimized}
                          className={`absolute inset-0 h-full w-full object-contain transition-all duration-300 scale-[1.13] sm:scale-100 ${
                            hasHoverImage ? "group-hover:opacity-0" : ""
                          }`}
                        />
                        {hasHoverImage ? (
                          <Image
                            src={secondaryImage}
                            alt={`${product.title} alternate image`}
                            fill
                            sizes="(max-width: 640px) 270px, (max-width: 1024px) 235px, 245px"
                            unoptimized={secondaryImageUnoptimized}
                            className="absolute inset-0 h-full w-full object-contain opacity-0 transition-all duration-300 group-hover:opacity-100 scale-[1.13] sm:scale-100"
                          />
                        ) : null}
                      </div>
                    ) : (
                      <div className="mx-auto h-[228px] w-full max-w-[270px] rounded bg-slate-100 sm:h-[190px] sm:max-w-[235px] lg:h-[210px] lg:max-w-[245px]" />
                    )}
                  </Link>

                  <div className="mt-4 inline-flex items-center justify-center rounded-md border border-[#ff8b2b] px-3 py-1 text-[14px] font-semibold text-[#ff7f00] md:text-[15px]">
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
                      <i className="fa-brands fa-whatsapp mr-1.5" aria-hidden="true" />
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
