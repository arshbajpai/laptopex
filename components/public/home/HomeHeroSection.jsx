import {
  CityInlineEditableImage,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";
import FaIcon from "@/components/shared/FaIcon";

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
    <section className="bg-[linear-gradient(to_bottom,#0a5c9e,#002e4d)] px-4 pb-6 pt-[calc(1.25rem+64px)] font-['Lato',sans-serif] text-white md:pb-8 md:pt-[calc(1.5rem+64px)]">
      <div className="mx-auto flex min-h-[360px] w-full max-w-[1280px] items-center justify-center md:min-h-[430px] lg:min-h-[470px]">
        <div className="grid w-full items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:gap-4 lg:gap-6">
          <div className="flex w-full items-end justify-center md:order-2 md:justify-end">
            <CityInlineEditableImage
              src={imageUrl}
              alt={imageAlt}
              className="mx-auto h-auto max-h-[250px] w-full max-w-[240px] object-contain object-bottom sm:max-h-[320px] sm:max-w-[300px] md:mx-0 md:max-h-[410px] md:max-w-[410px] lg:max-h-[450px] lg:max-w-[460px] xl:max-h-[500px] xl:max-w-[500px]"
              wrapperClassName="flex w-full items-end justify-center md:justify-end"
              sizes="(max-width: 640px) 240px, (max-width: 768px) 300px, (max-width: 1024px) 410px, (max-width: 1280px) 460px, 500px"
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

          <div className="md:order-1 md:max-w-[700px]">
            <h1 className="text-center text-[1.7rem] font-bold uppercase leading-[1.08] sm:text-[2rem] md:text-left md:text-[2.35rem] lg:text-[2.7rem]">
              <span className="md:inline-block md:whitespace-nowrap">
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
                />
              </span>{" "}
              <span className="mt-2 inline-block rounded bg-[#ffc107] px-[8px] py-[2px] text-black">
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
              className="mt-4 max-w-[620px] text-center text-[1rem] leading-[1.5] text-white/95 sm:text-[1.06rem] md:text-left md:text-[1.12rem]"
              modalRows={4}
            />
            <div className="mt-5 flex flex-wrap justify-center gap-3 md:justify-start">
              <a
                href="https://wa.me/919999999999?text=Hi%20LaptopEx"
                data-laptopex-whatsapp-link="1"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-[#006c3d] px-5 py-3 text-[16px] font-bold leading-none text-white transition hover:brightness-110"
              >
                <FaIcon
                  iconClassName="fa-brands fa-whatsapp"
                  className="text-[17px] leading-none"
                  aria-hidden="true"
                />
                <span className="leading-none">Chat Now</span>
              </a>
              <a
                href="#"
                data-laptopex-enquiry-trigger="1"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-md bg-slate-100 px-5 py-3 text-[16px] font-bold leading-none text-black transition hover:bg-white"
              >
                <FaIcon
                  iconClassName="fa-regular fa-comment-dots"
                  className="text-[17px] leading-none"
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
