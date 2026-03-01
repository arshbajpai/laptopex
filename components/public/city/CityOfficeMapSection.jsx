import SectionHeading from "@/components/public/common/SectionHeading";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";

export default function CityOfficeMapSection({
  heading,
  address,
  mapEmbedUrl,
  inlineEdit = null,
}) {
  if (!mapEmbedUrl) {
    return null;
  }

  const inlineEnabled = Boolean(inlineEdit?.enabled && inlineEdit?.cityPageId);

  return (
    <section className="bg-[#f3f3f3] px-4 pb-0 pt-10">
      <div className="mx-auto max-w-[1200px] text-center">
        <SectionHeading
          title={
            <CityInlineEditableText
              as="span"
              value={heading}
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path="office.heading"
              modalTitle="Edit Office section heading"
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
          value={address}
          className="mt-3 text-[16px] leading-[1.7] text-[#666]"
          cityPageId={inlineEdit?.cityPageId}
          enabled={inlineEnabled}
          path="office.address"
          modalTitle="Edit Office address"
          modalRows={4}
        />
      </div>

      <div className="mt-6">
        <iframe
          src={mapEmbedUrl}
          title={heading}
          className="block h-[400px] w-full border-0 md:h-[420px]"
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </section>
  );
}
