import { notFound } from "next/navigation";
import { getProductWarrantyLabel } from "@/utils/productWarranty";
import { generateCategorySchema } from "@/utils/listingStructuredData";
import { cleanListingUrl, listingLocation } from "./brandListing";
import { Controls, Gallery } from "./BrandControls";
import { Icon } from "@/app/second-hand-laptop/UI";
import FaIcon from "@/components/shared/FaIcon";
import s from "./brand.module.css";

const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function Hero({ brand, category, title, intro, action, listingId }) {
  return (
    <header className={s.hero} data-brand={brand.key}>
      <div className={s.inner}>
        <nav className={s.breadcrumb} aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{category.name}</span>
        </nav>
        <div className={s.heading}>
          {!action && <p className={s.label}>Category Collection</p>}
          <h1>{title}</h1>
        </div>
        <div className={s.visual}>
          <img
            src={brand.image}
            width="1254"
            height="1254"
            fetchPriority="high"
            loading="eager"
            alt={brand.alt}
          />
        </div>
        <div className={s.description}>
          <p>{intro}</p>
          {action && (
            <a className={s.primary} href={"#" + listingId}>
              {action}
              <Icon name="arrow" size={17} />
            </a>
          )}
        </div>
      </div>
    </header>
  );
}

function Card({ product, index }) {
  const href = "/product/" + product.slug + "/";
  const photoUrls = [...new Set((product.images || []).filter(Boolean))].slice(0, 5);
  const split = product.title.indexOf(" (");
  const title = split > 0 ? product.title.slice(0, split) : product.title;
  const compare = Number(product.comparePrice);
  const whatsapp =
    "https://wa.me/918826297962?text=" +
    encodeURIComponent("Hi LaptopEx, I want to buy this laptop: " + product.title);
  return (
    <article className={s.card}>
      <Gallery images={photoUrls} title={product.title} href={href} eager={index < 2} />
      <div className={s.cardBody}>
        <div className={s.warranty}>
          <Icon name="shield" size={16} />
          {getProductWarrantyLabel(product, "3 Year Warranty")}
        </div>
        <h2>
          <a href={href}>
            {title}
            {split > 0 && (
              <>
                {" "}
                <span>{product.title.slice(split + 1)}</span>
              </>
            )}
          </a>
        </h2>
        <div className={s.price}>
          {Number.isFinite(compare) && compare > Number(product.basePrice) && (
            <del>{price.format(compare)}</del>
          )}
          <strong>{price.format(product.basePrice)}</strong>
        </div>
        <div className={s.actions}>
          <a className={s.primary} href={href} aria-label={"Buy Now · " + title}>
            Buy Now
            <Icon name="arrow" size={15} />
          </a>
          <a
            className={s.whatsapp}
            href={whatsapp}
            aria-label={"WhatsApp · " + title}
            data-laptopex-whatsapp-link="1"
            target="_blank"
            rel="noreferrer"
          >
            <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
            WhatsApp
          </a>
        </div>
      </div>
    </article>
  );
}

function Pagination({ page, pages, href }) {
  // Keep a short window even when a brand grows to hundreds of result pages.
  const numbers = Array.from(
    new Set([1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages)),
  ).sort((a, b) => a - b);
  return (
    <nav aria-label="Product pages" className={s.pagination}>
      <span>
        Page {page} of {pages}
      </span>
      <div>
        {page > 1 ? (
          <a rel="prev" href={href(page - 1)}>
            Previous
          </a>
        ) : (
          <span aria-disabled="true">Previous</span>
        )}
        {numbers.map((n, i) => (
          <div key={n} className={s.pageNumber}>
            {n > numbers[i - 1] + 1 && <span aria-hidden="true">…</span>}
            {n === page ? (
              <span aria-current="page">{n}</span>
            ) : (
              <a aria-label={"Page " + n} href={href(n)}>
                {n}
              </a>
            )}
          </div>
        ))}
        {page < pages ? (
          <a rel="next" href={href(page + 1)}>
            Next
          </a>
        ) : (
          <span aria-disabled="true">Next</span>
        )}
      </div>
    </nav>
  );
}

export default function BrandCollection({
  category,
  slug,
  brand,
  title,
  intro,
  action,
  listingId,
  searchParams,
  products,
  totalCount,
  pageSize,
  page,
  pages,
  filterProps,
  children,
}) {
  if (page > pages) notFound();
  const basePath = "/" + slug + "/";
  const { site, canonical } = listingLocation(slug, searchParams);
  const { filters, dynamicSelections, activeFilterChips } = filterProps;
  const query = {
    ...filters,
    ...Object.fromEntries(Object.entries(dynamicSelections).map(([key, value]) => ["attr_" + key, value])),
  };
  const href = (n) => cleanListingUrl(basePath, { ...query, page: n });
  const chips = activeFilterChips.map(({ key, label }) => {
    const values = { ...query };
    if (key === "price") {
      delete values.priceMin;
      delete values.priceMax;
    } else delete values[key.replace(/^dynamic-/, "attr_")];
    return { key, label, href: cleanListingUrl(basePath, values) + "#" + listingId };
  });
  const schema = generateCategorySchema({
    url: canonical,
    slug,
    title,
    description: intro,
    products: products.map((p) => site + "/product/" + p.slug + "/"),
  });
  const list = schema["@graph"].find((e) => e["@type"] === "ItemList");
  list.itemListElement.forEach((item, i) => {
    item.name = products[i].title;
  });
  const crumbs = schema["@graph"].find((e) => e["@type"] === "BreadcrumbList");
  crumbs.itemListElement[1].name = category.name;
  return (
    <main className={s.root}>
      <script
        id={"laptopex-category-schema-" + slug}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
      />
      <Hero {...{ brand, category, title, intro, action, listingId }} />
      <section id={listingId} className={s.listing} aria-label={category.name}>
        <Controls
          key={href(page)}
          {...filterProps}
          chips={chips}
          basePath={basePath}
          listingId={listingId}
          brandName={category.name}
          count={totalCount}
          first={(page - 1) * pageSize + 1}
          last={(page - 1) * pageSize + products.length}
        />
        {products.length ? (
          <div className={s.grid}>
            {products.map((p, i) => (
              <Card key={p._id} product={p} index={i} />
            ))}
          </div>
        ) : (
          <div className={s.empty}>
            <Icon name="search" size={32} />
            <p>No products found</p>
            <p>Try changing filters or clear all filters to see more products.</p>
            <a className={s.primary} href={basePath + "#" + listingId}>
              Clear Filters
            </a>
          </div>
        )}
        <Pagination page={page} pages={pages} href={href} />
      </section>
      {children}
    </main>
  );
}
