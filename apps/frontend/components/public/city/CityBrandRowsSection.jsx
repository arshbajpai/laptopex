import Link from "next/link";
import SectionHeading from "@/components/public/common/SectionHeading";
import {
  CityInlineEditableImage,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";

function getBrandImageSize(src) {
  const value = String(src || "").toLowerCase();
  if (value.includes("dell-1-600x600")) {
    return { width: 600, height: 600 };
  }
  if (value.includes("hp-1-300x300")) {
    return { width: 300, height: 300 };
  }
  if (value.includes("lenovo")) {
    return { width: 300, height: 300 };
  }
  return { width: 300, height: 300 };
}

export default function CityBrandRowsSection({
  heading,
  introText,
  rows = [],
  cityName,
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
              value={heading || `Best Refurbished Laptop Brands In ${cityName}`}
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path="brandsHeading"
              modalTitle="Edit Brands section heading"
              modalMultiline={false}
            />
          }
          as="h2"
          align="center"
          titleClassName="text-[26px] font-bold leading-tight text-black md:text-[30px]"
        />
        <CityInlineEditableText
          as="p"
          value={introText}
          className="mx-auto mt-4 max-w-[1000px] text-center text-[16px] leading-[1.75] text-[#555]"
          cityPageId={inlineEdit?.cityPageId}
          enabled={inlineEnabled}
          path="brandsIntro"
          modalTitle="Edit Brands section intro"
          modalRows={5}
        />

        <div className="mt-8">
          {rows.map((row, index) => {
            const imageSize = getBrandImageSize(row.image);
            return (
              <article
                key={`${row.title}-${index}`}
                className={`border-b border-[#dddddd] py-7 ${
                  index === 0 ? "border-t border-[#dddddd]" : ""
                }`}
              >
                <div
                  className={`flex flex-col items-center gap-6 md:items-start ${
                    index % 2 === 1 ? "md:flex-row-reverse" : "md:flex-row"
                  }`}
                >
                  <div className="flex w-full justify-center md:w-[240px] md:flex-shrink-0">
                    <Link href={row.href} title={row.title}>
                      <CityInlineEditableImage
                        src={row.image}
                        alt={row.title}
                        width={imageSize.width}
                        height={imageSize.height}
                        sizes="150px"
                        optimizeImage
                        className="h-[150px] w-[150px] object-contain"
                        cityPageId={inlineEdit?.cityPageId}
                        enabled={inlineEnabled}
                        path={`brandRows.${index}.image`}
                        modalTitle={`Edit brand row #${index + 1} image`}
                      />
                    </Link>
                  </div>

                  <div className="w-full text-center md:text-left">
                    <div className="text-[24px] font-bold leading-tight text-black md:text-[28px]">
                      <Link href={row.href} className="hover:text-[#ff9800]">
                        <CityInlineEditableText
                          as="span"
                          value={row.title}
                          cityPageId={inlineEdit?.cityPageId}
                          enabled={inlineEnabled}
                          path={`brandRows.${index}.title`}
                          modalTitle={`Edit brand row #${index + 1} title`}
                          modalMultiline={false}
                        />
                      </Link>
                    </div>
                    <CityInlineEditableText
                      as="p"
                      value={row.description}
                      className="mt-3 text-[16px] leading-[1.75] text-[#555]"
                      cityPageId={inlineEdit?.cityPageId}
                      enabled={inlineEnabled}
                      path={`brandRows.${index}.description`}
                      modalTitle={`Edit brand row #${index + 1} description`}
                      modalRows={6}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
