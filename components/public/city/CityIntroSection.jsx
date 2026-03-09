import SectionHeading from "@/components/public/common/SectionHeading";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";

export default function CityIntroSection({
  cityName,
  heading,
  introText,
  headingPath = "refurbishedHeading",
  inlineEdit = null,
}) {
  const inlineEnabled = Boolean(inlineEdit?.enabled && inlineEdit?.cityPageId);

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1000px] rounded-[16px] bg-white p-6 text-center shadow-sm md:p-8">
        <SectionHeading
          title={
            <CityInlineEditableText
              as="span"
              value={heading || `Refurbished Laptops In ${cityName}`}
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path={headingPath}
              modalTitle="Edit refurbished laptops heading"
              modalMultiline={false}
            />
          }
          as="h2"
          align="center"
          titleClassName="text-[26px] font-bold leading-tight text-black md:text-[30px]"
          showUnderline={false}
        />
        <CityInlineEditableText
          as="p"
          value={introText}
          className="mt-4 text-[16px] leading-[1.75] text-[#555]"
          cityPageId={inlineEdit?.cityPageId}
          enabled={inlineEnabled}
          path="refurbishedIntro"
          modalTitle="Edit Refurbished Intro content"
          modalRows={7}
        />

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href="#callback"
            className="inline-flex rounded-md bg-black px-4 py-2.5 text-[15px] font-semibold text-white transition hover:bg-[#111]"
          >
            Get a Call Back
          </a>
          <a
            href="https://wa.me/919999999999?text=Hi%20LaptopEx"
            data-laptopex-whatsapp-link="1"
            target="_blank"
            rel="noreferrer"
            className="inline-flex rounded-md bg-[#198754] px-4 py-2.5 text-[15px] font-semibold text-white transition hover:bg-[#146c43]"
          >
            Let&apos;s Chat
          </a>
        </div>
      </div>
    </section>
  );
}
