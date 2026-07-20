import Image from "next/image";

const INSTAGRAM_URL = "https://www.instagram.com/laptopexprime/";

const PHOTOS = [
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1784290871836-e6b29cd51307.webp",
    alt: "Nisha from Delhi with refurbished Dell Latitude 7470 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1784290827587-12c000d135b9.webp",
    alt: "Ahmed Ali from Ghaziabad with refurbished Dell Latitude 5480 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1784290766720-3f012b237eff.webp",
    alt: "Surya from Ghaziabad with refurbished Dell Latitude 5480 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1784290594219-a039a75b358a.webp",
    alt: "Rajesh from Noida with refurbished HP EliteBook 840 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1784290513210-c7d206b42cd7.webp",
    alt: "Appzime Technologies team with refurbished Dell Latitude 5480 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1783774047139-874b1c62c7ed.webp",
    alt: "Shreyam Kumar from Noida with refurbished Lenovo ThinkPad T480 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1783774001739-b141100b28b4.webp",
    alt: "Pankaj from Noida with refurbished Dell Latitude 5490 laptop from LaptopEx",
  },
  {
    src: "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/uploads/customers/thumbs/1783773952500-c4b0ce3eef7d.webp",
    alt: "Sujay Chatterjee from New Delhi with refurbished Dell Latitude 5490 laptop from LaptopEx",
  },
];

export default function BangaloreHappyCustomersSection() {
  return (
    <section id="happy-customers" className="bg-slate-50 px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px]">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-black md:text-[26px]">#HappyCustomers</h2>
          <div className="mx-auto mt-3 h-1 w-20 rounded-full bg-[#ff9800]" />
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {PHOTOS.map((photo) => (
            <a
              key={photo.src}
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener"
              className="group relative aspect-square overflow-hidden rounded-lg"
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                loading="lazy"
                sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, 25vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </a>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap justify-center gap-3.5">
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener"
            className="inline-flex h-[42px] items-center justify-center rounded-md bg-[#ff9800] px-6 text-[15px] font-bold text-white transition hover:brightness-95"
          >
            Load More
          </a>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener"
            className="inline-flex h-[42px] items-center justify-center rounded-md bg-[#333] px-6 text-[15px] font-bold text-white transition hover:brightness-110"
          >
            View More Instagram
          </a>
        </div>
      </div>
    </section>
  );
}
