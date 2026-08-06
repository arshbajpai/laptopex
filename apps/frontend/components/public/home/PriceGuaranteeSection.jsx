import Image from "next/image";
import FaIcon from "@/components/shared/FaIcon";

export default function PriceGuaranteeSection() {
  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px] rounded-2xl border border-[#d6c07a] bg-[#ead585] p-[30px] shadow-[0_10px_30px_rgba(0,0,0,0.06)]">
        <div className="flex flex-col-reverse items-center justify-between gap-4 text-center md:flex-row md:text-left">
          <div className="min-w-[280px] flex-1 p-[10px]">
            <h3 className="text-[26px] font-bold leading-[1.3] text-black">
              No one beats our prices and quality
            </h3>
            <p className="mb-[30px] mt-4 text-[14px] text-[#333333] md:text-[16px]">
              We challenge the lowest price - Guaranteed! Get top-quality refurbished laptops with
              3-year warranty and 20-day return if quality does not meet your expectations.
            </p>
            <div className="flex flex-wrap justify-center gap-[10px] md:justify-start">
              <a
                href="https://wa.me/917983990134?text=Hi%20LaptopEx"
                data-laptopex-whatsapp-link="1"
                className="inline-flex h-10 items-center justify-center rounded-md bg-[#006c3d] px-[18px] text-[15px] font-bold text-white transition hover:brightness-110"
                target="_blank"
                rel="noreferrer"
              >
                <FaIcon iconClassName="fa-brands fa-whatsapp" className="mr-2 text-base" aria-hidden="true" />
                Chat Now
              </a>
              <a
                href="#enquire"
                data-laptopex-enquiry-trigger="1"
                className="inline-flex h-10 items-center justify-center rounded-md border border-[#333333] bg-[#333333] px-[18px] text-[15px] font-bold text-white transition hover:bg-[#222222]"
              >
                <FaIcon
                  iconClassName="fa-regular fa-comment-dots"
                  className="mr-2 text-base"
                  aria-hidden="true"
                />
                Enquire Now
              </a>
            </div>
          </div>

          <div className="min-w-[220px] p-[10px] text-center">
            <Image
              src="/images/home/lowest-price-transparant.webp"
              alt="Lowest prices on refurbished laptops"
              width={300}
              height={300}
              sizes="(max-width: 768px) 200px, 300px"
              className="h-[200px] w-[200px] object-contain md:h-[300px] md:w-[300px]"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
