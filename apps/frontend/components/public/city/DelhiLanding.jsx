import Link from "next/link";
import FaIcon from "@/components/shared/FaIcon";
import { CityShoppingHero, CityQuoteCard, Icon } from "./CityShoppingSections";
import { CityInlineEditableImage as EditableImage, CityInlineEditableText as EditableText } from "./inline/CityInlineEditors";
import HappyCustomersSection from "@/components/public/home/HappyCustomersSection";
import GoogleReviewsSection from "@/components/public/home/GoogleReviewsSection";
import HomeBlogsSection from "@/components/public/home/HomeBlogsSection";
import CityPartnerLeadSection from "./CityPartnerLeadSection";
import CityTopDealsSection from "./CityTopDealsSection";
import DelhiStock from "./DelhiStock";
import DelhiBuyingGuide from "./DelhiBuyingGuide";
import s from "./DelhiLanding.module.css";

const terms = [
  ["shield", "/3-year-warranty/", "View coverage"],
  ["delivery", "/pay-after-delivery/", "Check eligibility"],
  ["returns", "/20-day-return-policy/", "Read the policy"],
];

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
      <CityQuoteCard prompt="Tell us your budget, Delhi PIN code and what you’ll use the laptop for." />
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
  const hero = content.hero || {};
  const useDelhiPhoto = !hero.imageUrl || hero.imageUrl === "/lp/preowned/hero.webp";
  return <main className={s.page}>
    <CityShoppingHero
      hero={hero}
      editor={inlineEdit}
      title={hero.title || "Second Hand Laptop in Delhi"}
      description="Compare refurbished Dell, HP and Lenovo laptops. In eligible Delhi PIN codes, you can check your laptop at home before you pay."
      image={useDelhiPhoto ? "/lp/delhi/india-gate-laptop.webp" : hero.imageUrl}
      imageAlt={useDelhiPhoto ? "Open business laptop with India Gate in the background" : hero.imageAlt}
      stockId="delhi-stock"
      terms={terms}
    />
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
