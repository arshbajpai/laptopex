import { HOME_FAQ_ITEMS } from "@/config/website-static-content";
import QuoteLeadForm from "@/components/public/common/QuoteLeadForm";
import SectionHeading from "@/components/public/common/SectionHeading";
import HomeFaqAccordionClient from "@/components/public/home/HomeFaqAccordionClient";

export default function QuoteFaqSection({ faqItems }) {
  const resolvedFaqItems = Array.isArray(faqItems) && faqItems.length > 0 ? faqItems : HOME_FAQ_ITEMS;

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto grid max-w-[1240px] gap-6 lg:grid-cols-[40%_60%] lg:gap-0">
        <div className="rounded-[8px] bg-[#022b42] p-8">
          <h3 className="text-center text-[24px] font-bold leading-[1.2] text-white">Request a Quote</h3>

          <QuoteLeadForm
            radioName="lookingForFaq"
            formKey="home-quote-faq-form"
            source="home-quote-faq"
            formClassName="mx-auto mt-6 max-w-[420px] space-y-4"
            groupClassName="flex flex-wrap items-center gap-4 text-white sm:flex-nowrap"
          />
        </div>

        <div className="lg:pl-10">
          <SectionHeading
            title="Frequently Asked Questions"
            as="h3"
            align="left"
            titleClassName="text-[26px] font-bold leading-[1.2] text-black md:text-[52px] lg:text-[50px]"
            underlineClassName="mt-4 h-[4px] w-[280px] bg-black"
          />
          <HomeFaqAccordionClient items={resolvedFaqItems} />
        </div>
      </div>
    </section>
  );
}
