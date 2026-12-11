import QuoteLeadForm from "@/components/public/common/QuoteLeadForm";
import { CityInlineEditableImage } from "@/components/public/city/inline/CityInlineEditors";

export default function CityQuoteFormSection({
  imageUrl = "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/premium-quality-refurbished-laptop.webp",
  imageAlt = "Premium Quality Refurbished Laptop",
  inlineEdit = null,
}) {
  const inlineEnabled = Boolean(inlineEdit?.enabled && inlineEdit?.cityPageId);

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto grid max-w-[1200px] gap-5 md:grid-cols-2">
        <div className="aspect-[4/3] w-full min-w-0 overflow-hidden rounded-[10px] shadow-[0_0_20px_rgba(0,0,0,0.2)] md:min-h-[420px]">
          <CityInlineEditableImage
            src={imageUrl}
            alt={imageAlt}
            width={576}
            height={786}
            sizes="(max-width: 768px) calc(100vw - 32px), 590px"
            optimizeImage
            className="h-full w-full object-cover"
            cityPageId={inlineEdit?.cityPageId}
            enabled={inlineEnabled}
            path="quote.imageUrl"
            modalTitle="Edit quote section image"
          />
        </div>

        <div
          className="rounded-[12px] bg-[#022b42] p-6 text-white shadow-[0_0_20px_rgba(0,0,0,0.2)] md:p-8"
          id="enquire"
        >
          <h3 className="mb-5 text-[34px] font-bold leading-none text-white">Request a Quote</h3>

          <QuoteLeadForm
            radioName="lookingForQuote"
            formKey="city-quote-form"
            source="city-quote-form"
            formClassName="space-y-4"
            groupClassName="mb-1 flex flex-wrap items-center gap-4 text-white"
            inputClassName="h-12 w-full rounded-[8px] border-0 bg-[#efefef] px-4 text-[16px] text-[#2f2f2f] placeholder:text-[#777777] focus:outline-none"
            textareaClassName="w-full rounded-[8px] border-0 bg-[#efefef] px-4 py-3 text-[16px] text-[#2f2f2f] placeholder:text-[#777777] focus:outline-none"
            submitClassName="h-12 w-full rounded-none bg-[#ff9800] px-5 text-[16px] font-bold text-black transition hover:bg-[#e68a00]"
          />

          <p className="mt-3 text-center text-[13px] text-[#d3d3d3]">
            This site is protected by reCAPTCHA and the Google{" "}
            <a
              href="https://policies.google.com/privacy?hl=en"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-white"
            >
              Privacy Policy
            </a>{" "}
            and{" "}
            <a
              href="https://policies.google.com/terms?hl=en"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-white"
            >
              Terms of Service
            </a>{" "}
            apply.
          </p>
        </div>
      </div>
    </section>
  );
}
