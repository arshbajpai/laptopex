import Link from "next/link";
import { CityQuoteCard, CityShoppingHero, Icon } from "./CityShoppingSections";
import { CityInlineEditableImage as EditableImage, CityInlineEditableText as EditableText } from "./inline/CityInlineEditors";
import DelhiStock from "./DelhiStock";
import DeliveryPinCheck from "./DeliveryPinCheck";
import theme from "./DelhiLanding.module.css";
import s from "./HyderabadLanding.module.css";

const terms = [
  ["delivery", "#delivery", "Check your PIN"],
  ["shield", "/3-year-warranty/", "View coverage"],
  ["support", "#hyderabad-support", "Get support"],
];

export default function HyderabadLanding({ cityPage, stock, inlineEdit }) {
  const { content, faq = [] } = cityPage;
  const { hero, quote } = content;
  return (
    <main className={theme.page + " " + s.page}>
      <CityShoppingHero
        hero={hero}
        editor={inlineEdit}
        title={hero.title}
        description={<EditableText {...inlineEdit} path="refurbishedIntro" value={content.refurbishedIntro} modalTitle="Edit introduction" />}
        image={hero.imageUrl}
        imageAlt={hero.imageAlt}
        stockId="hyderabad-stock"
        layoutClassName={s.banner}
        terms={terms}
      />
      <DelhiStock {...stock} inlineEdit={inlineEdit} stockId="hyderabad-stock" cityName="Hyderabad" />
      <section id="delivery" className={theme.help + " " + s.delivery} aria-labelledby="delivery-title">
        <div className={theme.wrap}>
          <div className={theme.helpCopy}>
            <div className={theme.kicker}>Hyderabad delivery</div>
            <h2 id="delivery-title">
              <EditableText {...inlineEdit} path="refurbishedHeading" value={content.refurbishedHeading} modalTitle="Edit delivery heading" />
            </h2>
            <p className={theme.copy}>Enter your PIN to see the district and payment options shown at checkout.</p>
            <DeliveryPinCheck />
            <p className={s.note}>
              <strong>Ordering in Gachibowli?</strong> PIN 500032 may show K.V.Rangareddy as the district.
              Include your flat or office number, building and locality in the address.
            </p>
            <EditableImage {...inlineEdit} path="quote.imageUrl" modalTitle="Edit laptop image"
              src={quote.imageUrl} alt={quote.imageAlt} width={1080} height={720} loading="lazy" className={theme.helpPhoto} />
          </div>
          <CityQuoteCard prompt="Share your budget, PIN code and what you’ll use the laptop for. We’ll help you choose a model." />
        </div>
      </section>
      <section id="hyderabad-support" className={s.support}>
        <div className={theme.wrap + " " + s.columns}>
          <div>
            <div className={theme.kicker}>After your purchase</div>
            <EditableText {...inlineEdit} as="h2" path="topDealsHeading" value={content.topDealsHeading} modalTitle="Edit support heading" />
            <EditableText {...inlineEdit} as="p" className={theme.copy} path="topDealsDescription" value={content.topDealsDescription} modalTitle="Edit support details" />
            <div className={s.supportLinks}>
              <Link href="/support/">Raise or track a ticket <Icon name="arrow" size={17} /></Link>
              <a href="tel:+917303134098"><Icon name="phone" size={16} /> +91 73031 34098</a>
            </div>
          </div>
          <div className={s.faq}>
            <h2>Order questions</h2>
            {faq.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p className={theme.copy}>{answer}</p>
              </details>
            ))}
            <div className={s.policyLinks}>
              <Link href="/shipping-policy/">Shipping policy</Link>
              <Link href="/20-day-return-policy/">Returns and replacements</Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
