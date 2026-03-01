import SectionHeading from "@/components/public/common/SectionHeading";
import slugify from "@/utils/slugify";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";

export default function CityChannelPartnersSection({
  heading,
  description,
  cityLinks = [],
  inlineEdit = null,
}) {
  const inlineEnabled = Boolean(inlineEdit?.enabled && inlineEdit?.cityPageId);

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px]">
        <SectionHeading
          title={
            <CityInlineEditableText
              as="span"
              value={heading}
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path="channelPartnersHeading"
              modalTitle="Edit Channel Partners heading"
              modalMultiline={false}
            />
          }
          as="h2"
          align="center"
          titleClassName="text-[26px] font-bold leading-tight text-black md:text-[30px]"
          underlineClassName="mt-4 h-[6px] w-[280px] max-w-[70%] bg-black md:w-[320px]"
        />

        <CityInlineEditableText
          as="p"
          value={description}
          className="mx-auto mt-4 max-w-[1000px] text-center text-[16px] leading-[1.75] text-[#555]"
          cityPageId={inlineEdit?.cityPageId}
          enabled={inlineEnabled}
          path="channelPartnersDescription"
          modalTitle="Edit Channel Partners description"
          modalRows={5}
        />

        <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {cityLinks.map((cityItem) => {
            const city = typeof cityItem === "string" ? cityItem : cityItem?.label;
            const href =
              typeof cityItem === "string"
                ? `/second-hand-laptop-in-${slugify(cityItem)}`
                : cityItem?.href || `/second-hand-laptop-in-${slugify(city || "")}`;

            if (!city) {
              return null;
            }

            return (
            <a
              key={city}
              href={href}
              className="inline-flex h-10 items-center justify-center rounded bg-black px-2 text-center text-[14px] font-semibold text-white transition hover:bg-[#ff9800]"
            >
              {city}
            </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
