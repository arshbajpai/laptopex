import Image from "next/image";
import QuoteLeadForm from "@/components/public/common/QuoteLeadForm";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";

export default function CityPartnerLeadSection({
  heading = "We are Looking Channel Partners",
  backgroundImage = "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/corporate-banner-11-copy1-copy.webp",
  inlineEdit = null,
}) {
  const inlineEnabled = Boolean(inlineEdit?.enabled && inlineEdit?.cityPageId);

  return (
    <section className="bg-[#f3f3f3] px-0 pb-6 pt-0">
      <div className="relative mx-auto mb-5 min-h-[350px] max-w-[1450px] overflow-hidden px-3 py-2">
        {backgroundImage ? (
          <Image
            src={backgroundImage}
            alt=""
            fill
            sizes="100vw"
            className="object-cover object-center"
            loading="lazy"
            unoptimized={!canUseNextImageOptimization(backgroundImage)}
          />
        ) : null}
        <div className="relative grid min-h-[330px] items-center gap-4 lg:grid-cols-[1fr_1fr_1.1fr]">
          <div className="hidden lg:block" aria-hidden="true" />

          <div className="px-2 text-center lg:text-left">
            <CityInlineEditableText
              as="h2"
              value={heading}
              className="mb-0 text-[42px] font-bold leading-[1.1] text-black"
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path="partnerCta.heading"
              modalTitle="Edit partner CTA heading"
              modalMultiline={false}
            />
          </div>

          <div className="w-full bg-[#fcfafa]">
            <div className="p-[13px] md:p-[25px]">
              <QuoteLeadForm
                showLookingFor={false}
                formKey="city-partner-lead-form"
                source="city-partner-lead"
                formClassName="space-y-4"
                inputClassName="h-10 w-full rounded-[2px] border border-[#bdbdbd] bg-white px-3 text-[14px] text-[#303030] placeholder:text-[#777] focus:outline-none"
                textareaClassName="w-full rounded-[2px] border border-[#bdbdbd] bg-white px-3 py-2 text-[14px] text-[#303030] placeholder:text-[#777] focus:outline-none"
                textareaRows={2}
                namePlaceholder="Full Name"
                phonePlaceholder="Enter Mobile Number"
                emailPlaceholder="Enter Email ID"
                messagePlaceholder="Enter your message"
                submitClassName="inline-flex h-10 w-full items-center justify-center rounded-[2px] bg-[#ff9800] px-8 text-[15px] font-bold text-white transition hover:bg-[#e68a00]"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
