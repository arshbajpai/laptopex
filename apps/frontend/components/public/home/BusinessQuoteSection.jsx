import { BUSINESS_FEATURES } from "@/config/website-static-content";
import QuoteLeadForm from "@/components/public/common/QuoteLeadForm";
import { fetchFromApi } from "@/utils/serverApi";

export default async function BusinessQuoteSection() {
  const payload = await fetchFromApi("/api/settings/shared-modules");
  const settings = payload?.settings || {};
  const titlePrefix = settings?.businessTitlePrefix || "Looking For Refurbished Laptops";
  const titleHighlight = settings?.businessTitleHighlight || "For Your Business?";
  const businessFeatures =
    Array.isArray(settings?.businessFeatures) && settings.businessFeatures.length > 0
      ? settings.businessFeatures
      : BUSINESS_FEATURES;

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto grid max-w-[1200px] gap-5 lg:grid-cols-2">
        <div className="rounded-[12px] bg-[#00324d] p-6 text-white md:p-7">
          <h3 className="text-[24px] font-bold leading-[1.25] md:text-[24px]">
            {titlePrefix} <span className="text-[#ffb300]">{titleHighlight}</span>
          </h3>

          <div className="mt-6 space-y-5">
            {businessFeatures.map((feature) => (
              <article key={feature.title} className="flex items-start gap-3">
                <span className="mt-1 text-[20px] leading-none text-[#ffb300]">&#10003;</span>
                <div>
                  <h4 className="text-[18px] font-bold leading-[1.35] text-[#ffb300]">
                    {feature.title}
                  </h4>
                  <p className="mt-1.5 text-[14px] leading-[1.6] text-[#ecf3f8]">
                    {feature.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="rounded-[12px] bg-[#00324d] p-6 md:p-7" id="enquire">
          <h3 className="text-[24px] font-bold leading-[1.2] text-white md:text-[24px]">Request a Quote</h3>

          <QuoteLeadForm
            radioName="lookingForBusiness"
            formKey="home-business-quote-form"
            source="home-business-quote"
            formClassName="mt-5 space-y-4"
            groupClassName="flex flex-wrap items-center gap-4 text-white"
            inputClassName="h-12 w-full rounded-none border-0 bg-[#efefef] px-4 text-[16px] text-[#2f2f2f] placeholder:text-[#7a7a7a] focus:outline-none"
            textareaClassName="w-full rounded-none border-0 bg-[#efefef] px-4 py-3 text-[16px] text-[#2f2f2f] placeholder:text-[#7a7a7a] focus:outline-none"
            submitClassName="inline-flex h-11 items-center justify-center rounded-[4px] bg-[#ff9800] px-8 text-[16px] font-bold text-white transition hover:bg-[#ea8a00]"
          />
        </div>
      </div>
    </section>
  );
}
