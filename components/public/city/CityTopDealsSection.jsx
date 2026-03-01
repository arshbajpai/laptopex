import SectionHeading from "@/components/public/common/SectionHeading";
import {
  CityInlineEditableImage,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";

export default function CityTopDealsSection({
  heading,
  description,
  infoCards = [],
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
              path="topDealsHeading"
              modalTitle="Edit Top Deals heading"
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
          value={description}
          className="mx-auto mt-4 max-w-[1000px] text-center text-[16px] leading-[1.75] text-[#555]"
          cityPageId={inlineEdit?.cityPageId}
          enabled={inlineEnabled}
          path="topDealsDescription"
          modalTitle="Edit Top Deals description"
          modalRows={5}
        />

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {infoCards.map((card, index) => (
            <article
              key={`${card.title}-${index}`}
              className="rounded-[12px] border border-[#ececec] bg-white p-5 text-center shadow-sm"
            >
              <CityInlineEditableImage
                src={card.image}
                alt={card.title}
                className="mx-auto h-[110px] w-auto object-contain"
                cityPageId={inlineEdit?.cityPageId}
                enabled={inlineEnabled}
                path={`infoCards.${index}.image`}
                modalTitle={`Edit info card #${index + 1} image`}
              />
              <CityInlineEditableText
                as="h3"
                value={card.title}
                className="mt-4 text-[20px] font-bold text-black"
                cityPageId={inlineEdit?.cityPageId}
                enabled={inlineEnabled}
                path={`infoCards.${index}.title`}
                modalTitle={`Edit info card #${index + 1} title`}
                modalMultiline={false}
              />
              <CityInlineEditableText
                as="p"
                value={card.description}
                className="mt-2 text-[15px] leading-[1.7] text-[#5a5a5a]"
                cityPageId={inlineEdit?.cityPageId}
                enabled={inlineEnabled}
                path={`infoCards.${index}.description`}
                modalTitle={`Edit info card #${index + 1} description`}
                modalRows={4}
              />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
