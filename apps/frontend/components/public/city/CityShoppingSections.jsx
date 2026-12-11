import Link from "next/link";
import FaIcon from "@/components/shared/FaIcon";
import QuoteLeadForm from "@/components/public/common/QuoteLeadForm";
import { CityInlineEditableImage as EditableImage, CityInlineEditableText as EditableText } from "./inline/CityInlineEditors";
import s from "./DelhiLanding.module.css";

const icons = {
  down: "M12 3v17m-7-7 7 7 7-7",
  arrow: "M3 12h17m-7-7 7 7-7 7",
  phone: "m7 3 3 5-2.4 2.3a15 15 0 0 0 6 6l2.4-2.4 5 3-1.2 3.3c-.4 1-1.8 1-2.9.8A19.7 19.7 0 0 1 3 7.2c-.3-1.3-.2-2.5.8-3L7 3Z",
  support: "M3 15v-3a9 9 0 0 1 18 0v5a4 4 0 0 1-4 4h-5M3 12h4v6H5a2 2 0 0 1-2-2v-4Zm18 0h-4v6h3",
  shield: "M12 2 3.5 5v6c0 5.2 3.1 8.7 8.5 11 5.4-2.3 8.5-5.8 8.5-11V5L12 2Zm-4 9.6 2.8 2.8 5.5-5.6",
  delivery: "M4 17H2V5h13v12H8M15 9h4l3 4v4h-2M15 17h1M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  returns: "M4 5v6h6M4.2 11a8.5 8.5 0 1 1 1.1 6M12 8v5l3 1.5",
  chevron: "m9 6 6 6-6 6",
};

export function Icon({ name, size = 19 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

export function CityShoppingHero({ hero, editor, title, description, image, imageAlt, stockId, terms, layoutClassName = "" }) {
  const callHref = !hero.callbackHref || ["#", "#callback"].includes(hero.callbackHref) ? "#enquire" : hero.callbackHref;
  return <>
    <section className={s.hero}>
      <div className={[s.heroLayout, layoutClassName].filter(Boolean).join(" ")}>
        <div className={s.heroText}>
          <nav className={s.crumb} aria-label="Breadcrumb">
            <Link href="/">Home</Link><Icon name="chevron" size={13} /><span aria-current="page">{title}</span>
          </nav>
          <EditableText {...editor} as="h1" path="hero.title" value={title} modalTitle="Edit hero title" modalMultiline={false} />
          <p>{description}</p>
          <div className={s.actions}>
            <a href={"#" + stockId} className={s.primary}>Explore laptops <Icon name="down" /></a>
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
          src={image}
          alt={imageAlt}
          width={1440} height={960} priority loading="eager" fetchPriority="high"
          path="hero.imageUrl" modalTitle="Edit hero image" />
      </div>
    </section>
    <nav className={s.benefits} aria-label="Shopping information">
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

export function CityQuoteCard({ prompt }) {
  return (
    <div id="enquire" className={s.formCard}>
      <h2>Request a Quote</h2>
      <p>{prompt}</p>
      <QuoteLeadForm
        radioName="lookingForQuote" formKey="city-quote-form" source="city-quote-form"
        formClassName={s.form} groupClassName={s.radios} inputClassName={s.input}
        textareaClassName={s.input} textareaRows={3} submitClassName={s.submit} />
      <p className={s.legal}>This site is protected by reCAPTCHA and the Google{" "}
        <a href="https://policies.google.com/privacy?hl=en" target="_blank" rel="noreferrer">Privacy Policy</a>{" "}and{" "}
        <a href="https://policies.google.com/terms?hl=en" target="_blank" rel="noreferrer">Terms of Service</a> apply.</p>
    </div>
  );
}
