import Link from "next/link";
import FaIcon from "@/components/shared/FaIcon";
import QuoteLeadForm from "@/components/public/common/QuoteLeadForm";
import { CityInlineEditableImage as EditableImage, CityInlineEditableText as EditableText } from "./inline/CityInlineEditors";
import HappyCustomersSection from "@/components/public/home/HappyCustomersSection";
import GoogleReviewsSection from "@/components/public/home/GoogleReviewsSection";
import HomeBlogsSection from "@/components/public/home/HomeBlogsSection";
import CityPartnerLeadSection from "./CityPartnerLeadSection";
import CityTopDealsSection from "./CityTopDealsSection";
import DelhiStock from "./DelhiStock";
import DelhiBuyingGuide from "./DelhiBuyingGuide";
import s from "./DelhiLanding.module.css";

const icons = {
  down: "M12 3v17m-7-7 7 7 7-7",
  arrow: "M3 12h17m-7-7 7 7-7 7",
  phone: "m7 3 3 5-2.4 2.3a15 15 0 0 0 6 6l2.4-2.4 5 3-1.2 3.3c-.4 1-1.8 1-2.9.8A19.7 19.7 0 0 1 3 7.2c-.3-1.3-.2-2.5.8-3L7 3Z",
  shield: "M12 2 3.5 5v6c0 5.2 3.1 8.7 8.5 11 5.4-2.3 8.5-5.8 8.5-11V5L12 2Zm-4 9.6 2.8 2.8 5.5-5.6",
  delivery: "M4 17H2V5h13v12H8M15 9h4l3 4v4h-2M15 17h1M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  returns: "M4 5v6h6M4.2 11a8.5 8.5 0 1 1 1.1 6M12 8v5l3 1.5",
  chevron: "m9 6 6 6-6 6",
};

function Icon({ name, size = 19 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

const terms = [
  ["shield", "/3-year-warranty/", "View coverage"],
  ["delivery", "/pay-after-delivery/", "Check eligibility"],
  ["returns", "/20-day-return-policy/", "Read the policy"],
];

function Hero({ hero, editor }) {
  const useDelhiPhoto = !hero.imageUrl || hero.imageUrl === "/lp/preowned/hero.webp";
  const callHref = !hero.callbackHref || ["#", "#callback"].includes(hero.callbackHref) ? "#enquire" : hero.callbackHref;
  const title = hero.title || "Second Hand Laptop in Delhi";
  return <>
    <section className={s.hero}>
      <div className={s.heroLayout}>
        <div className={s.heroText}>
          <nav className={s.crumb} aria-label="Breadcrumb">
            <Link href="/">Home</Link><Icon name="chevron" size={13} /><span aria-current="page">{title}</span>
          </nav>
          <EditableText {...editor} as="h1" path="hero.title" value={title} modalTitle="Edit hero title" modalMultiline={false} />
          <p>Compare refurbished Dell, HP and Lenovo laptops. In eligible Delhi PIN codes, you can check your laptop at home before you pay.</p>
          <div className={s.actions}>
            <a href="#delhi-stock" className={s.primary}>Explore laptops <Icon name="down" /></a>
            <a href={callHref} className={s.secondary}>
              <Icon name="phone" size={17} />
              <EditableText {...editor} path="hero.callbackLabel" value={hero.callbackLabel || "Get a Call Back"} modalTitle="Edit callback button label" modalMultiline={false} />
            </a>
            {hero.chatHref && (
              <a href={hero.chatHref} data-laptopex-whatsapp-link="1" target="_blank" rel="noreferrer" className={s.heroChat}>
                <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
                <EditableText {...editor} path="hero.chatLabel" value={hero.chatLabel || "Let's Chat"} modalTitle="Edit chat button label" modalMultiline={false} />
              </a>
            )}
          </div>
        </div>
        <EditableImage {...editor} wrapperClassName={s.heroPhoto} className={s.heroImage}
          src={useDelhiPhoto ? "/lp/delhi/india-gate-laptop.webp" : hero.imageUrl}
          alt={useDelhiPhoto ? "Open business laptop with India Gate in the background" : hero.imageAlt}
          width={1440} height={960} priority loading="eager" fetchPriority="high"
          path="hero.imageUrl" modalTitle="Edit hero image" />
      </div>
    </section>
    <nav className={s.benefits} aria-label="Warranty, payment and replacement policies">
      <div className={s.wrap}>
        {(hero.features || []).map(({ text }, i) => {
          const [icon, href, label] = terms[i] || ["shield", "#enquire", "Ask a question"];
          return <a href={href} key={text}>
            <Icon name={icon} size={29} />
            <span>
              <EditableText {...editor} value={text} path={`hero.features.${i}.text`} modalTitle="Edit benefit" modalMultiline={false} />
              <small>{label} <Icon name="chevron" size={12} /></small>
            </span>
          </a>;
        })}
      </div>
    </nav>
  </>;
}

function BuyingHelp({ content, editor }) {
  const quote = content.quote || {};
  const usePhoto = !quote.imageUrl || quote.imageUrl.endsWith("/premium-quality-refurbished-laptop.webp");
  return <section className={s.help}>
    <div className={s.wrap}>
      <div className={s.helpCopy}>
        <div className={s.kicker}>Buying in Delhi</div>
        <EditableText {...editor} as="h2" value={content.refurbishedHeading} path="refurbishedHeading" modalTitle="Edit introduction heading" modalMultiline={false} />
        <EditableText {...editor} as="p" className={s.copy} value={content.refurbishedIntro} path="refurbishedIntro" modalTitle="Edit introduction" modalRows={8} />
        <div className={s.helpActions}>
          <a href="https://wa.me/918826297962?text=Hi%20LaptopEx" data-laptopex-whatsapp-link="1" target="_blank" rel="noreferrer" className={s.chat}>
            <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
            Let&apos;s Chat
          </a>
          <a href="#choose">Read the buying guide <Icon name="arrow" size={16}/></a>
        </div>
        <EditableImage {...editor} src={usePhoto ? "/lp/preowned/expert.webp" : quote.imageUrl} alt={usePhoto ? "Comparing laptop options on a call" : quote.imageAlt}
          path="quote.imageUrl" modalTitle="Edit quote section image" width={1080} height={720} loading="lazy" className={s.helpPhoto} />
      </div>
      <div id="enquire" className={s.formCard}>
        <h2>Request a Quote</h2>
        <p>Tell us your budget, Delhi PIN code and what you’ll use the laptop for.</p>
        <QuoteLeadForm
          radioName="lookingForQuote" formKey="city-quote-form" source="city-quote-form"
          formClassName={s.form} groupClassName={s.radios} inputClassName={s.input}
          textareaClassName={s.input} textareaRows={3} submitClassName={s.submit} />
        <p className={s.legal}>This site is protected by reCAPTCHA and the Google{" "}
          <a href="https://policies.google.com/privacy?hl=en" target="_blank" rel="noreferrer">Privacy Policy</a>{" "}and{" "}
          <a href="https://policies.google.com/terms?hl=en" target="_blank" rel="noreferrer">Terms of Service</a> apply.</p>
      </div>
    </div>
  </section>;
}

function Brands({ content, editor }) {
  return <section id="delhi-brands" className={s.brands}>
    <div className={s.wrap}>
      <div className={s.kicker}>Shop by brand</div>
      <EditableText {...editor} as="h2" path="brandsHeading" value={content.brandsHeading} modalTitle="Edit brands heading" modalMultiline={false}/>
      <EditableText {...editor} as="p" className={s.copy} path="brandsIntro" value={content.brandsIntro} modalTitle="Edit brands introduction" />
      <div className={s.brandGrid}>
        {(content.brandRows || []).map((row,i) => <article key={row.href}>
          <Link href={row.href} className={s.brandLink}>
            <EditableImage {...editor} src={row.image} alt={row.title} width={65} height={65} sizes="65px" optimizeImage loading="lazy"
              path={`brandRows.${i}.image`} modalTitle="Edit brand logo" />
            <EditableText {...editor} as="h3" value={row.title} path={`brandRows.${i}.title`} modalTitle="Edit brand title" modalMultiline={false} />
            <Icon name="arrow" />
          </Link>
          <EditableText {...editor} as="p" className={s.copy} value={row.description} path={`brandRows.${i}.description`} modalTitle="Edit brand description" />
        </article>)}
      </div>
    </div>
  </section>;
}

export default function DelhiLanding({ cityPage, stock, inlineEdit }) {
  const content = cityPage.content || {};
  return <main className={s.page}>
    <Hero hero={content.hero || {}} editor={inlineEdit} />
    <DelhiStock {...stock} inlineEdit={inlineEdit} />
    <BuyingHelp content={content} editor={inlineEdit} />
    <Brands content={content} editor={inlineEdit} />
    <DelhiBuyingGuide faq={cityPage.faq} />
    <div className={s.service}>
      <CityTopDealsSection heading={content.topDealsHeading} description={content.topDealsDescription} infoCards={content.infoCards} inlineEdit={inlineEdit} />
    </div>
    <div className={s.customers}><HappyCustomersSection priorityCity={cityPage.happyCustomersPriorityCity || ""} /></div>
    <div className={s.reviews}><GoogleReviewsSection /></div>
    <div className={s.posts}><HomeBlogsSection /></div>
    <div className={s.partners}><CityPartnerLeadSection heading={content.partnerCta?.heading} backgroundImage={content.partnerCta?.backgroundImage} inlineEdit={inlineEdit} /></div>
  </main>;
}
