const BRANDS = [
  {
    key: "dell",
    logoLabel: "Dell",
    logoClassName: "bg-[#0f84cf] text-[18px]",
    title: "Refurbished Dell Laptops",
    text: "Dell Latitude laptops are among the most popular choices for Bangalore professionals, students and businesses. Built for long hours of work and everyday reliability, every refurbished Dell laptop is thoroughly tested for battery health, keyboard performance, display quality and port functionality before it reaches you — backed by our 3-Year On-Site Warranty.",
    href: "https://www.laptopex.com/dell-second-hand-laptop/",
    linkLabel: "Shop Dell Laptops",
  },
  {
    key: "hp",
    logoLabel: "hp",
    logoClassName: "bg-[#079bd6] text-[34px] lowercase",
    title: "Refurbished HP Laptops",
    text: "Need something reliable for daily work? Professionals across Bangalore trust HP EliteBook and ProBook models for their performance, durability and security features. Every HP laptop we sell is refurbished, quality-tested and backed by our 3-Year On-Site Warranty.",
    href: "https://www.laptopex.com/hp-second-hand-laptop/",
    linkLabel: "Shop HP Laptops",
  },
  {
    key: "lenovo",
    logoLabel: "Lenovo",
    logoClassName: "bg-[#ed1c24] text-[13px]",
    title: "Refurbished Lenovo Laptops",
    text: "Upgrading from an old laptop that's finally given up? A Lenovo ThinkPad is one of the smartest steps up. Known for its keyboard and rugged build, the ThinkPad remains a favourite among Bangalore's professionals and students — every unit is refurbished, tested and covered by our 3-Year On-Site Warranty.",
    href: "https://www.laptopex.com/lenovo-second-hand-laptop/",
    linkLabel: "Shop Lenovo Laptops",
  },
];

export default function BangaloreBrandsSection() {
  return (
    <section id="refurbished-laptop-brands" className="bg-white px-4 py-14 md:py-18">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-8 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            By Brand
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">
            Best Refurbished Laptop Brands In Bangalore
          </h2>
          <p className="mx-auto mt-4 max-w-[880px] text-base leading-[1.7] text-[#4b5563]">
            Find the brand you trust. Dell, HP, Lenovo, Apple, Acer, ASUS and more — all available
            as certified refurbished laptops in Bangalore, tested and backed by LaptopEx support.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {BRANDS.map((brand) => (
            <article
              key={brand.key}
              className="rounded-lg border border-[#d8dde6] bg-white p-6"
            >
              <div className="flex items-start gap-4">
                <span
                  className={`flex h-[78px] w-[78px] flex-none items-center justify-center rounded-lg font-extrabold uppercase text-white ${brand.logoClassName}`}
                >
                  {brand.logoLabel}
                </span>
                <h3 className="pt-2 text-xl font-extrabold leading-tight text-[#070d25]">
                  {brand.title}
                </h3>
              </div>
              <p className="mt-5 text-[15px] leading-[1.72] text-[#4b5563]">{brand.text}</p>
              <a
                href={brand.href}
                className="mt-3.5 inline-block text-[15px] font-extrabold text-[#20a943] hover:underline"
              >
                {brand.linkLabel} &rarr;
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
