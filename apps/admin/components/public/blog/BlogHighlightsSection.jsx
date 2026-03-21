import Image from "next/image";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeCards(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      title: normalizeText(item?.title),
      image: normalizeText(item?.image),
      alt: normalizeText(item?.alt),
      description: normalizeText(item?.description),
    }))
    .filter((item) => item.title || item.image || item.description);
}

export default function BlogHighlightsSection({
  enabled = true,
  title = "Product Highlights",
  items = [],
}) {
  const cards = normalizeCards(items);
  if (!enabled || cards.length === 0) {
    return null;
  }

  return (
    <section className="mt-10 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 md:rounded-2xl md:p-9">
      <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">{title}</h2>
      <div className="mt-6 grid gap-5 md:grid-cols-3">
        {cards.map((item, index) => (
          <article
            key={`${item.title || "blog-highlight"}-${index}`}
            className="rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5 text-center shadow-[0_10px_24px_rgba(15,23,42,0.06)]"
          >
            {item.image ? (
              <div className="mx-auto inline-flex rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Image
                  src={item.image}
                  alt={item.alt || item.title || `Blog highlight ${index + 1}`}
                  width={168}
                  height={168}
                  unoptimized
                  className="h-[136px] w-[136px] object-contain sm:h-[156px] sm:w-[156px]"
                />
              </div>
            ) : null}
            {item.title ? (
              <h3 className="mt-4 text-[18px] font-bold leading-tight text-slate-900 sm:text-[20px]">
                {item.title}
              </h3>
            ) : null}
            {item.description ? (
              <p className="mt-2 text-[13px] leading-5 text-slate-600 sm:text-sm">
                {item.description}
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

