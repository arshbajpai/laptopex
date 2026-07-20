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
  const shouldPreventHighlightWrap = String(highlightText || "").trim().length <= 18;

  return (
    <section
      data-laptopex-mobile-sticky-blocker="1"
      className="flex min-h-[100svh] items-center bg-[linear-gradient(to_bottom,#0a5c9e,#002e4d)] px-4 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] pt-[calc(env(safe-area-inset-top)+0.75rem+64px)] font-['Lato',sans-serif] text-white md:block md:min-h-0 md:pb-8 md:pt-[calc(1.5rem+64px)]"
    >
      <div className="mx-auto flex w-full max-w-[1280px] flex-1 items-center justify-center md:min-h-[430px] md:flex-none lg:min-h-[470px]">
        <div className="grid w-full items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:gap-4 lg:gap-6">
          <div className="flex w-full items-end justify-center md:order-2 md:justify-end">
            <CityInlineEditableImage
              src={imageUrl}
              alt={imageAlt}
              className="mx-auto h-auto max-h-[clamp(21.5rem,44svh,31.75rem)] w-full max-w-[clamp(18rem,89vw,26rem)] object-contain object-bottom sm:max-h-[clamp(23.5rem,47svh,34.5rem)] sm:max-w-[clamp(19rem,84vw,27rem)] md:mx-0 md:max-h-[410px] md:max-w-[410px] lg:max-h-[450px] lg:max-w-[460px] xl:max-h-[500px] xl:max-w-[500px]"
              wrapperClassName="flex w-full items-end justify-center md:justify-end"
              width={400}
              height={300}
              sizes="(max-width: 640px) 89vw, (max-width: 768px) 84vw, (max-width: 1024px) 410px, (max-width: 1280px) 460px, 500px"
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

          <div className="mx-auto w-full max-w-[640px] md:order-1 md:mx-0 md:max-w-[700px]">
            <h1 className="text-center text-[2rem] font-bold uppercase leading-[1.04] sm:text-[2.2rem] md:text-left md:text-[2.35rem] lg:text-[2.7rem]">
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
              </span>
              <span className="mt-2 block md:mt-3">
                <span
                  className={`inline-block rounded bg-[#ffc107] px-[10px] py-[4px] leading-none text-black ${
                    shouldPreventHighlightWrap ? "whitespace-nowrap text-[0.92em]" : ""
                  }`}
                >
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
              className="mx-auto mt-5 max-w-[34rem] text-center text-[1.12rem] leading-[1.55] text-white/95 sm:text-[1.16rem] md:mx-0 md:text-left md:text-[1.12rem]"
              modalRows={4}
            />
            <div className="mt-7 mx-auto grid w-full max-w-[360px] grid-cols-2 gap-3 sm:max-w-[400px] md:mx-0 md:flex md:max-w-none md:justify-start">
              <a
                href="https://wa.me/917983990134?text=Hi%20LaptopEx"
                data-laptopex-whatsapp-link="1"
                className="inline-flex min-h-[54px] w-full min-w-0 items-center justify-center gap-2 rounded-md bg-[#006c3d] px-3.5 py-3 text-[15px] font-bold leading-none text-white transition hover:brightness-110 sm:px-5 sm:text-[16px] md:w-auto md:min-w-[152px]"
              >
                <FaIcon
                  iconClassName="fa-brands fa-whatsapp"
                  className="text-[17px] leading-none"
                  aria-hidden="true"
                />
                <span className="leading-none">Chat Now</span>
              </a>
              <a
                href="#enquire"
                data-laptopex-enquiry-trigger="1"
                className="inline-flex min-h-[54px] w-full min-w-0 items-center justify-center gap-2 rounded-md bg-slate-100 px-3.5 py-3 text-[15px] font-bold leading-none text-black transition hover:bg-white sm:px-5 sm:text-[16px] md:w-auto md:min-w-[152px]"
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
