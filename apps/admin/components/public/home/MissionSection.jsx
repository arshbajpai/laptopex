import {
  CityInlineEditableImage,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";

export default function MissionSection({
  content,
  inlineEdit = null,
  inlinePathBase = "mission",
}) {
  const mission = content || {};
  const introParagraphs = Array.isArray(mission.introParagraphs) ? mission.introParagraphs : [];
  const relationParagraphs = Array.isArray(mission?.relation?.paragraphs)
    ? mission.relation.paragraphs
    : [];
  const highPerformanceParagraphs = Array.isArray(mission?.highPerformance?.paragraphs)
    ? mission.highPerformance.paragraphs
    : [];
  const highPerformanceList = Array.isArray(mission?.highPerformance?.list)
    ? mission.highPerformance.list
    : [];
  const resourceType = inlineEdit?.resourceType || "city-page";
  const resourceId = inlineEdit?.resourceId || inlineEdit?.cityPageId || "";
  const inlineScope = inlineEdit?.scope || "content";
  const inlineEnabled = Boolean(
    inlineEdit?.enabled &&
      inlinePathBase &&
      (resourceType === "home-page" ? true : Boolean(resourceId)),
  );

  return (
    <section className="bg-[#f3f3f3] px-4 py-10">
      <div className="mx-auto max-w-[1200px]">
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_360px]">
          <div>
            <CityInlineEditableText
              as="h3"
              value={mission.title || "Our Mission"}
              className="text-[26px] font-bold leading-tight text-black md:text-[30px]"
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={inlineScope}
              path={`${inlinePathBase}.title`}
              modalTitle="Edit mission title"
              modalMultiline={false}
            />
            {introParagraphs.map((paragraph, index) => (
              <CityInlineEditableText
                key={`intro-${index + 1}`}
                as="p"
                value={paragraph}
                className="mt-5 text-[16px] leading-[1.9] text-[#5f5f5f]"
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={inlineScope}
                path={`${inlinePathBase}.introParagraphs.${index}`}
                modalTitle={`Edit mission intro paragraph #${index + 1}`}
                modalRows={5}
              />
            ))}
          </div>
          <div className="mx-auto w-full max-w-[360px]">
            <CityInlineEditableImage
              src={mission.imageUrl || "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/corporate-banner.webp"}
              alt="Our mission"
              className="h-auto w-full rounded-[8px] object-cover"
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={inlineScope}
              path={`${inlinePathBase}.imageUrl`}
              folder="home-page"
              modalTitle="Edit mission image"
            />
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <article className="rounded-[8px] border border-[#d8d8d8] bg-white p-6">
            <CityInlineEditableText
              as="h4"
              value={
                mission?.relation?.title ||
                "What is the Exact Relation between Refurbished Laptop and Second Hand Laptop?"
              }
              className="text-[20px] font-bold leading-[1.4] text-black"
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={inlineScope}
              path={`${inlinePathBase}.relation.title`}
              modalTitle="Edit relation card title"
              modalMultiline={false}
            />
            {relationParagraphs.map((paragraph, index) => (
              <CityInlineEditableText
                key={`relation-${index + 1}`}
                as="p"
                value={paragraph}
                className="mt-3 text-[15px] leading-[1.9] text-[#5f5f5f]"
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={inlineScope}
                path={`${inlinePathBase}.relation.paragraphs.${index}`}
                modalTitle={`Edit relation paragraph #${index + 1}`}
                modalRows={6}
              />
            ))}
          </article>

          <article className="rounded-[8px] border border-[#d8d8d8] bg-white p-6">
            <CityInlineEditableText
              as="h4"
              value={
                mission?.highPerformance?.title ||
                "What Do You Usually Get With A High-Performance Used Laptop From LaptopEx?"
              }
              className="text-[20px] font-bold leading-[1.4] text-black"
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={inlineScope}
              path={`${inlinePathBase}.highPerformance.title`}
              modalTitle="Edit high-performance card title"
              modalMultiline={false}
            />
            {highPerformanceParagraphs.map((paragraph, index) => (
              <CityInlineEditableText
                key={`performance-${index + 1}`}
                as="p"
                value={paragraph}
                className="mt-3 text-[15px] leading-[1.9] text-[#5f5f5f]"
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={inlineScope}
                path={`${inlinePathBase}.highPerformance.paragraphs.${index}`}
                modalTitle={`Edit high-performance paragraph #${index + 1}`}
                modalRows={6}
              />
            ))}
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] leading-[1.9] text-[#5f5f5f]">
              {highPerformanceList.map((item, index) => (
                <li key={`hp-list-${index + 1}`}>
                  <CityInlineEditableText
                    as="span"
                    value={item}
                    cityPageId={resourceId}
                    resourceType={resourceType}
                    resourceId={resourceId}
                    enabled={inlineEnabled}
                    scope={inlineScope}
                    path={`${inlinePathBase}.highPerformance.list.${index}`}
                    modalTitle={`Edit high-performance list item #${index + 1}`}
                    modalMultiline={false}
                  />
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
