import Image from "next/image";
import FaIcon from "@/components/shared/FaIcon";

export default function BangalorePriceGuaranteeSection() {
  return (
    <section id="lowest-price-guarantee" className="bg-[#f3f3f3] px-4 py-10 md:py-12">
      <div className="mx-auto grid max-w-[1200px] items-center gap-6 rounded-2xl border border-[#d6c07a] bg-[#ead585] p-8 shadow-[0_10px_30px_rgba(0,0,0,0.06)] md:grid-cols-[minmax(0,1fr)_320px] md:p-12">
        <div className="text-center md:text-left">
          <h2 className="text-2xl font-extrabold text-black md:text-[28px]">
            No one beats our prices and quality
          </h2>
          <p className="mt-3 max-w-[560px] text-[15px] leading-[1.65] text-[#333] md:mx-0">
            We keep our prices the lowest in the market on refurbished commercial laptops. Found the same configuration cheaper somewhere? Tell us.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3.5 md:justify-start">
            <a
              href="https://wa.me/917983990134?text=Hi%20LaptopEx"
              target="_blank"
              rel="noopener"
              className="inline-flex h-[42px] items-center justify-center gap-2 rounded-md bg-[#008a44] px-6 text-[15px] font-bold text-white transition hover:brightness-105"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
              Chat Now
            </a>
            <a
              href="#visit-delivery"
              className="inline-flex h-[42px] items-center justify-center rounded-md bg-[#333] px-6 text-[15px] font-bold text-white transition hover:brightness-110"
            >
              Enquire Now
            </a>
          </div>
        </div>

        <div className="relative mx-auto h-[190px] w-[190px] md:h-[240px] md:w-[240px]">
          <Image
            src="/images/home/lowest-price-transparant.webp"
            alt="Lowest prices on refurbished laptops"
            fill
            loading="lazy"
            sizes="240px"
            className="object-contain"
          />
        </div>
      </div>
    </section>
  );
}
