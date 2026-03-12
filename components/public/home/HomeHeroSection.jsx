import {
  CityInlineEditableImage,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";

export default function HomeHeroSection({
  titlePrefix = "BUY REFURBISHED LAPTOPS WITH",
  highlightText = "3 YEAR WARRANTY",
  subtitle = "Get Free Trial Before Buying, No Need To Pay If You are Not Satisfied.",
  imageUrl = "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp",
  imageAlt = "second hand laptop",
  inlineEdit = null,
  inlinePathBase = "",
}) {
  const resourceType = inlineEdit?.resourceType || "city-page";
  const resourceId = inlineEdit?.resourceId || inlineEdit?.cityPageId || "";
  const inlineScope = inlineEdit?.scope || "content";
  const inlineEnabled = Boolean(
    inlineEdit?.enabled &&
      inlinePathBase &&
      (resourceType === "home-page" ? true : Boolean(resourceId)),
  );

  return (
    <section className="bg-[linear-gradient(to_bottom,#0a5c9e,#002e4d)] px-4 pb-12 pt-[calc(3rem+64px)] font-['Lato',sans-serif] text-white">
      <div className="mx-auto flex min-h-[60vh] w-full max-w-[1280px] items-center justify-center">
        <div className="grid w-full items-center gap-4 md:grid-cols-[1.05fr_0.95fr] md:gap-2">
          <div className="flex w-full items-center justify-center md:order-2 md:justify-center">
            <CityInlineEditableImage
              src={imageUrl}
              alt={imageAlt}
              className="mx-auto h-auto w-full max-w-[340px] object-contain sm:max-w-[440px] md:max-w-[780px] lg:max-w-[860px]"
              wrapperClassName="w-full"
              sizes="(max-width: 640px) 340px, (max-width: 768px) 440px, (max-width: 1024px) 780px, 860px"
              priority
              loading="eager"
              fetchPriority="high"
              optimizeImage
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={inlineScope}
              path={`${inlinePathBase}.imageUrl`}
              modalTitle="Edit hero image"
            />
          </div>

          <div className="md:order-1">
            <h1 className="text-center text-[1.8rem] font-bold uppercase leading-[1.25] md:text-[2.25rem] md:text-left">
              <CityInlineEditableText
                as="span"
                value={titlePrefix}
                cityPageId={resourceId}
                resourceType={resourceType}
                resourceId={resourceId}
                enabled={inlineEnabled}
                scope={inlineScope}
                path={`${inlinePathBase}.titlePrefix`}
                modalTitle="Edit hero title prefix"
                modalMultiline={false}
              />{" "}
              <span className="rounded bg-[#ffc107] px-[6px] text-black">
                <CityInlineEditableText
                  as="span"
                  value={highlightText}
                  cityPageId={resourceId}
                  resourceType={resourceType}
                  resourceId={resourceId}
                  enabled={inlineEnabled}
                  scope={inlineScope}
                  path={`${inlinePathBase}.highlightText`}
                  modalTitle="Edit hero highlighted text"
                  modalMultiline={false}
                />
              </span>
            </h1>
            <CityInlineEditableText
              as="p"
              value={subtitle}
              cityPageId={resourceId}
              resourceType={resourceType}
              resourceId={resourceId}
              enabled={inlineEnabled}
              scope={inlineScope}
              path={`${inlinePathBase}.subtitle`}
              modalTitle="Edit hero subtitle"
              className="mt-4 text-center text-[1.12rem] leading-[1.45] md:text-left md:text-[1.32rem]"
              modalRows={4}
            />
            <div className="mt-5 flex flex-wrap justify-center gap-4 md:justify-start">
              <a
                href="https://wa.me/919999999999?text=Hi%20LaptopEx"
                data-laptopex-whatsapp-link="1"
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#006c3d] px-[18px] py-[10px] text-[16px] font-bold leading-none text-white transition hover:brightness-110"
              >
                <i className="fa-brands fa-whatsapp text-[17px] leading-none" aria-hidden="true" />
                <span className="leading-none">Chat Now</span>
              </a>
              <a
                href="#"
                data-laptopex-enquiry-trigger="1"
                className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-100 px-[18px] py-[10px] text-[16px] font-bold leading-none text-black transition hover:bg-white"
              >
                <i
                  className="fa-regular fa-comment-dots text-[17px] leading-none"
                  aria-hidden="true"
                />
                <span className="leading-none">Enquire Now</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
