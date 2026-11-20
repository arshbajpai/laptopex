import FaIcon from "@/components/shared/FaIcon";

export default function CorporateBulkOfferSection() {
  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px] rounded-2xl border border-[#d6c07a] bg-[#ead585] p-5 shadow-[0_10px_30px_rgba(0,0,0,0.06)] md:p-7">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div>
            <h4 className="text-[28px] font-bold leading-[1.2] text-black">
              Exclusive Bulk Rates for Corporates &amp; Resellers!
            </h4>
            <p className="mt-3 text-[20px] leading-[1.3] text-[#1f2937]">
              Special Pricing for Corporates &amp; Resellers!
            </p>
            <p className="mt-2 text-[18px] leading-[1.35] text-[#1f2937]">
              Get Exclusive Bulk Discounts on Refurbished Laptops.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-[17px] font-semibold text-[#1f2937]">
              <span className="inline-flex items-center rounded-full border border-[#c2ac69] bg-[#f2e1a8] px-3 py-1.5">
                <FaIcon iconClassName="fa-solid fa-square-check" className="mr-2 text-[#0b7a3f]" aria-hidden="true" />
                Imported Premium Quality
              </span>
              <span className="inline-flex items-center rounded-full border border-[#c2ac69] bg-[#f2e1a8] px-3 py-1.5">
                <FaIcon iconClassName="fa-solid fa-square-check" className="mr-2 text-[#0b7a3f]" aria-hidden="true" />
                Lowest Price Guarantee
              </span>
              <span className="inline-flex items-center rounded-full border border-[#c2ac69] bg-[#f2e1a8] px-3 py-1.5">
                <FaIcon iconClassName="fa-solid fa-square-check" className="mr-2 text-[#0b7a3f]" aria-hidden="true" />
                After-Sales Support
              </span>
            </div>
          </div>

          <div className="flex w-full flex-col items-stretch gap-3 md:w-auto md:min-w-[220px]">
            <a
              href="https://wa.me/918826297962?text=Hi%20LaptopEx"
              data-laptopex-whatsapp-link="1"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-14 items-center justify-center rounded-xl bg-[#006c3d] px-6 text-[16px] font-semibold text-white transition hover:brightness-110 md:text-[17px]"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" className="mr-[5px]" aria-hidden="true" />
              CHAT NOW
            </a>
            <a
              href="#enquire"
              data-laptopex-enquiry-trigger="1"
              className="inline-flex h-14 items-center justify-center rounded-xl border border-[#c9c9c9] bg-white px-6 text-[16px] font-bold text-black transition hover:bg-[#f8f8f8] md:text-[17px]"
            >
              <FaIcon iconClassName="fa-regular fa-comment-dots" className="mr-[5px]" aria-hidden="true" />
              ENQUIRE NOW
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
