export default function CorporateBulkOfferSection() {
  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px] rounded-[10px] bg-[#ffd836] p-5 shadow-[0_8px_20px_rgba(0,0,0,0.05)]">
        <div className="flex flex-col items-center gap-5 text-center md:flex-row md:items-center md:justify-between md:gap-[200px] md:text-left">
          <div className="min-w-[250px] flex-1">
            <h4 className="text-[20px] font-bold leading-[1.3] text-black">
              Exclusive Bulk Rates for Corporates &amp; Resellers!
            </h4>
            <p className="mt-3 text-[14px] text-[#333333] md:text-[16px]">
              Special Pricing for Corporates &amp; Resellers!
            </p>
            <p className="mt-2 text-[14px] text-[#333333] md:text-[16px]">
              Get Exclusive Bulk Discounts on Refurbished Laptops.
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 font-semibold text-[#333333] md:justify-start">
              <span className="inline-flex items-center whitespace-nowrap">
                <i className="fa-solid fa-square-check mr-2 text-[#198754]" aria-hidden="true" />
                Imported Premium Quality
              </span>
              <span className="hidden md:inline">|</span>
              <span className="inline-flex items-center whitespace-nowrap">
                <i className="fa-solid fa-square-check mr-2 text-[#198754]" aria-hidden="true" />
                Lowest Price Guarantee
              </span>
              <span className="hidden md:inline">|</span>
              <span className="inline-flex items-center whitespace-nowrap">
                <i className="fa-solid fa-square-check mr-2 text-[#198754]" aria-hidden="true" />
                After-Sales Support
              </span>
            </div>
          </div>

          <div className="flex w-full min-w-[150px] flex-col items-center justify-center md:w-auto">
            <a
              href="https://wa.me/919999999999?text=Hi%20LaptopEx"
              data-laptopex-whatsapp-link="1"
              target="_blank"
              rel="noreferrer"
              className="mb-[10px] inline-flex w-full items-center justify-center rounded-md bg-[#006c3d] px-[15px] py-[10px] text-[16px] font-semibold text-white md:w-auto"
            >
              <i className="fa-brands fa-whatsapp mr-[5px]" aria-hidden="true" />
              CHAT NOW
            </a>
            <a
              href="#"
              data-laptopex-enquiry-trigger="1"
              className="inline-flex w-full items-center justify-center rounded-md border border-[#ddd] bg-white px-[15px] py-[10px] text-[16px] font-bold text-black md:w-auto"
            >
              <i className="fa-regular fa-comment-dots mr-[5px]" aria-hidden="true" />
              ENQUIRE NOW
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
