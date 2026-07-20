import {
  CityInlineEditableImage,
  CityInlineEditableText,
} from "@/components/public/city/inline/CityInlineEditors";
import FaIcon from "@/components/shared/FaIcon";

function FeatureIcon({ iconClassName = "", colorClassName = "" }) {
  return (
    <span className={`inline-flex w-6 justify-center ${colorClassName}`.trim()}>
      <FaIcon iconClassName={iconClassName} aria-hidden="true" />
    </span>
  );
}

export default function CityHeroBannerSection({
  title,
  features = [],
  imageUrl = "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2024/03/laptopex-banner.webp",
  imageAlt = "Laptop Offer",
  callbackHref = "#callback",
  callbackLabel = "Get a Call Back",
  chatHref = "https://wa.me/917983990134?text=Hi%20LaptopEx",
  chatLabel = "Let's Chat",
  inlineEdit = null,
}) {
  const inlineEnabled = Boolean(inlineEdit?.enabled && inlineEdit?.cityPageId);
  const resolvedCallbackHref =
    callbackHref && callbackHref !== "#" && callbackHref !== "#callback" ? callbackHref : "#enquire";

  return (
    <section className="bg-black px-4 pb-8 pt-[calc(64px+22px)] font-['Lato',sans-serif] text-white md:pb-10 md:pt-[calc(64px+28px)]">
      <div className="mx-auto max-w-[1320px]">
        <div className="flex flex-col-reverse items-center gap-7 lg:flex-row lg:gap-4">
          <div className="w-full text-center lg:w-8/12 lg:text-left">
            <CityInlineEditableText
              as="h1"
              value={title}
              className="text-[32px] font-bold uppercase leading-[1.2] md:text-[44px]"
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path="hero.title"
              modalTitle="Edit hero title"
              modalMultiline={false}
            />

            <ul className="mt-6 space-y-3 text-left text-[22px] font-normal leading-[1.2] md:space-y-4 md:text-[24px]">
              {features.map((feature, index) => (
                <li key={`${feature.text}-${index}`} className="flex items-center gap-2">
                  <FeatureIcon
                    iconClassName={feature.iconClassName || "fa-solid fa-check"}
                    colorClassName={feature.colorClassName}
                  />
                  <CityInlineEditableText
                    as="span"
                    value={feature.text}
                    cityPageId={inlineEdit?.cityPageId}
                    enabled={inlineEnabled}
                    path={`hero.features.${index}.text`}
                    modalTitle={`Edit hero feature #${index + 1}`}
                    modalMultiline={false}
                  />
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <a
                href={resolvedCallbackHref}
                className="inline-flex items-center gap-2 rounded-[8px] border border-[#f8f9fa] bg-[#f8f9fa] px-4 py-2.5 text-[16px] font-semibold text-black transition hover:bg-white"
              >
                <FaIcon iconClassName="fa-solid fa-phone" className="text-[15px]" aria-hidden="true" />
                <CityInlineEditableText
                  as="span"
                  value={callbackLabel}
                  cityPageId={inlineEdit?.cityPageId}
                  enabled={inlineEnabled}
                  path="hero.callbackLabel"
                  modalTitle="Edit callback button label"
                  modalMultiline={false}
                />
              </a>
              <a
                href={chatHref}
                data-laptopex-whatsapp-link="1"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-[8px] border border-[#198754] bg-[#198754] px-4 py-2.5 text-[16px] font-semibold text-white transition hover:bg-[#157347]"
              >
                <FaIcon
                  iconClassName="fa-brands fa-whatsapp"
                  className="text-[17px]"
                  aria-hidden="true"
                />
                <CityInlineEditableText
                  as="span"
                  value={chatLabel}
                  cityPageId={inlineEdit?.cityPageId}
                  enabled={inlineEnabled}
                  path="hero.chatLabel"
                  modalTitle="Edit chat button label"
                  modalMultiline={false}
                />
              </a>
            </div>
          </div>

          <div className="w-full text-center lg:w-4/12">
            <CityInlineEditableImage
              src={imageUrl}
              alt={imageAlt}
              width={407}
              height={444}
              sizes="(max-width: 1024px) 360px, 33vw"
              priority
              loading="eager"
              fetchPriority="high"
              optimizeImage
              className="mx-auto h-auto w-full max-w-[360px] rounded-[12px] object-contain shadow-[0_12px_30px_rgba(0,0,0,0.35)]"
              cityPageId={inlineEdit?.cityPageId}
              enabled={inlineEnabled}
              path="hero.imageUrl"
              modalTitle="Edit hero image"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
