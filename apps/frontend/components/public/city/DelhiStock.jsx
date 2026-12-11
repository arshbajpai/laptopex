import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/app/second-hand-laptop/UI";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";
import InlineProductDataSetControls from "@/components/public/home/InlineProductDataSetControls";
import { getProductDataSetGrid } from "@/components/public/home/ProductDataSetGridSection";
import FaIcon from "@/components/shared/FaIcon";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import DelhiStockControls from "./DelhiStockControls";
import s from "./DelhiStock.module.css";

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function LaptopCard({ product, cityName }) {
  const href = "/product/" + product.slug;
  const images = [...new Set((product.images || []).filter(Boolean))].slice(0, 2);
  const title = product.title.trim();
  const specs = title.match(/\s+\(([^()]+)\)$/);
  const model = specs ? title.slice(0, specs.index) : title;
  const price = Number(product.basePrice);
  const compare = Number(product.comparePrice);
  const warranty = product.warrantyLabel || getProductWarrantyLabel(product, "3 Year Warranty");
  const chat = "https://wa.me/918826297962?text=" +
    encodeURIComponent("Hi LaptopEx, I want details for " + product.title + (cityName ? " for delivery to " + cityName + "." : ""));

  return (
    <article className={s.card}>
      <Link className={s.photo} href={href} aria-label={title}>
        <span className={s.warranty}>
          <Icon name="shield" size={15} />
          {warranty}
        </span>
        <span className={s.images}>
          {images.map((src, i) => (
            <Image
              key={src}
              src={src}
              alt={i ? "" : title}
              fill
              sizes="(max-width: 759px) 47vw, (max-width: 1023px) 31vw, (max-width: 1248px) 23vw, 286px"
              unoptimized={!canUseNextImageOptimization(src)}
            />
          ))}
        </span>
      </Link>
      <div className={s.body}>
        <h3 className={s.model}>
          <Link href={href}>{model}</Link>
        </h3>
        {specs && (
          <p className={s.specs}>
            {specs[1].replace(/(RAM|SSD|HDD)\s*\/\s*/gi, "$1 · ")}
          </p>
        )}
        <div className={s.price}>
          <strong>{rupees.format(price)}</strong>
          {Number.isFinite(compare) && compare > price && <del>{rupees.format(compare)}</del>}
        </div>
        <div className={s.actions}>
          <Link href={href} className={s.buy} aria-label={"Buy Now · " + model}>
            Buy Now <Icon name="arrow" size={16} />
          </Link>
          <a
            href={chat}
            className={s.chat}
            aria-label={"WhatsApp · " + model}
            data-laptopex-whatsapp-link="1"
            target="_blank"
            rel="noreferrer"
          >
            <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    </article>
  );
}

export default async function DelhiStock({ dataSetSlug, title, description, limit, inlineEdit, cityName, stockId = "delhi-stock" }) {
  const { products, response, safeLimit } = dataSetSlug
    ? await getProductDataSetGrid(dataSetSlug, limit)
    : { products: [] };
  if (!products.length) {
    return (
      <section id={stockId} className={s.section}>
        <div className={s.inner}>
          <h2 className={s.title}>{title}</h2>
          <p className={s.description}>
            <Link className="underline" href="/second-hand-laptop/">Browse all laptops</Link> or{" "}
            <a className="underline" href="#enquire">request a quote</a> for your {cityName || "Delhi"} PIN code.
          </p>
        </div>
      </section>
    );
  }

  const resourceId = inlineEdit?.resourceId || inlineEdit?.cityPageId || "";
  const editor = {
    resourceId,
    resourceType: "city-page",
    enabled: Boolean(inlineEdit?.enabled && resourceId),
  };
  const heading = title || response?.dataSet?.name || "Products";
  // Keep product markup on the server. Only the order and visibility change on the client.
  const items = products.map((product) => ({
    id: product._id,
    processor: product.title.match(/\bi[57]\b/i)?.[0].toLowerCase(),
    price: Number(product.basePrice),
    card: <LaptopCard product={product} cityName={cityName} />,
  }));

  return (
    <section id={stockId} className={s.section} aria-labelledby={stockId + "-title"}>
      <div className={s.inner}>
        <InlineProductDataSetControls
          {...editor}
          dataSetSlug={dataSetSlug}
          limit={safeLimit}
          dataSetInline={{
            scope: "datasets",
            path: "trending",
            modalTitle: "Edit Top Trending product data set slug",
          }}
          limitInline={{
            scope: "content",
            path: "trendingLimit",
            modalTitle: "Select Top Trending product limit",
          }}
        />
        <h2 className={s.title} id={stockId + "-title"}>
          {editor.enabled ? (
            <CityInlineEditableText
              {...editor}
              cityPageId={resourceId}
              path="trendingHeading"
              value={heading}
              modalTitle="Edit Top Trending section heading"
              modalMultiline={false}
            />
          ) : heading}
        </h2>
        {description && (editor.enabled ? (
          <CityInlineEditableText
            {...editor}
            cityPageId={resourceId}
            as="p"
            path="trendingDescription"
            value={description}
            modalTitle="Edit Top Trending section description"
            modalRows={6}
            className={s.description}
          />
        ) : <p className={s.description}>{description}</p>)}
        <DelhiStockControls items={items} />
      </div>
    </section>
  );
}
