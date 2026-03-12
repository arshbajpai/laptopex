import { Lato } from "next/font/google";
import { WHY_LAPTOPEX_FEATURES } from "@/config/website-static-content";
import { CityInlineEditableText } from "@/components/public/city/inline/CityInlineEditors";

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

const ICON_BY_KEY = {
  warranty: "fas fa-award",
  returns: "fas fa-retweet",
  satisfaction: "fas fa-smile-beam",
  partners: "far fa-handshake",
};

const DEFAULT_CONTENT = {
  headingLine1: "Why LAPTOPEX? Read This Before You Buy a",
  headingLine2: "Second Hand Laptop",
  description:
    "We value your confidence and quality assurance when it comes to choosing to purchase a used laptop.",
  features: WHY_LAPTOPEX_FEATURES,
};

function normalizeHeadingText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeFeatures(features) {
  if (!Array.isArray(features) || features.length === 0) {
    return DEFAULT_CONTENT.features;
  }

  return features.map((item, index) => {
    const fallback = DEFAULT_CONTENT.features[index] || DEFAULT_CONTENT.features[0];

    return {
      key: item?.key || fallback?.key || `feature-${index}`,
      title: item?.title || fallback?.title || "",
      description: item?.description || fallback?.description || "",
    };
  });
}

export default function WhyLaptopexSection({
  content = {},
  inlineEdit = null,
}) {
  const whyContent = content?.whyLaptopex || {};
  const headingLine1 = normalizeHeadingText(whyContent?.headingLine1) || DEFAULT_CONTENT.headingLine1;
  const headingLine2 = normalizeHeadingText(whyContent?.headingLine2) || DEFAULT_CONTENT.headingLine2;
  const description = whyContent?.description || DEFAULT_CONTENT.description;
  const features = normalizeFeatures(whyContent?.features);
  const resourceType = inlineEdit?.resourceType || "city-page";
  const resourceId = inlineEdit?.resourceId || inlineEdit?.cityPageId || "";
  const inlineScope = inlineEdit?.scope || "content";
  const inlineEnabled = Boolean(
    inlineEdit?.enabled && (resourceType === "home-page" ? true : Boolean(resourceId)),
  );

  return (
    <section className={`${lato.className} bg-[#f3f3f3] px-5 py-10 text-slate-900`}>
      <div className="mx-auto w-full max-w-[1200px] text-center">
        <div className="relative mx-auto inline-block pb-4 text-[30px] font-bold leading-tight text-black">
          <CityInlineEditableText
            as="span"
            value={headingLine1}
            className="block text-black"
            highlightLaptopex
            cityPageId={resourceId}
            resourceType={resourceType}
            resourceId={resourceId}
            enabled={inlineEnabled}
            scope={inlineScope}
            path="whyLaptopex.headingLine1"
            modalTitle="Edit Why LAPTOPEX heading (line 1)"
            modalMultiline={false}
          />
          <CityInlineEditableText
            as="span"
            value={headingLine2}
            className="block text-black"
            highlightLaptopex
            cityPageId={resourceId}
            resourceType={resourceType}
            resourceId={resourceId}
            enabled={inlineEnabled}
            scope={inlineScope}
            path="whyLaptopex.headingLine2"
            modalTitle="Edit Why LAPTOPEX heading (line 2)"
            modalMultiline={false}
          />
          <span className="lp-section-underline absolute bottom-0 left-1/2 -translate-x-1/2" />
        </div>

        <CityInlineEditableText
          as="p"
          value={description}
          className="mx-auto mb-8 mt-5 text-base font-normal text-[#444444]"
          cityPageId={resourceId}
          resourceType={resourceType}
          resourceId={resourceId}
          enabled={inlineEnabled}
          scope={inlineScope}
          path="whyLaptopex.description"
          modalTitle="Edit Why LAPTOPEX intro text"
          modalRows={4}
        />

        <div className="flex flex-wrap justify-center gap-5">
          {features.map((item, index) => (
            <article
              key={`${item.key}-${index}`}
              className="w-full max-w-[500px] rounded-[10px] bg-white px-[30px] py-[30px] text-center shadow-[0_2px_8px_rgba(0,0,0,0.1)]"
            >
              <i
                aria-hidden="true"
                className={`${ICON_BY_KEY[item.key] || "fas fa-award"} text-[50px] text-[#f7a400]`}
              />
              <CityInlineEditableText
                as="h3"
                value={item.title}
                className="mt-4 text-[26px] font-bold text-[#663300]"
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={inlineScope}
                path={`whyLaptopex.features.${index}.title`}
                modalTitle={`Edit Why LAPTOPEX card #${index + 1} title`}
                modalMultiline={false}
              />
              <CityInlineEditableText
                as="p"
                value={item.description}
                className="mx-auto mt-3 text-base font-normal leading-8 text-[#202020]"
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={inlineScope}
                path={`whyLaptopex.features.${index}.description`}
                modalTitle={`Edit Why LAPTOPEX card #${index + 1} description`}
                modalRows={5}
              />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
