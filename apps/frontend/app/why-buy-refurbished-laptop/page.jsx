import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import { catalogue } from "../second-hand-laptop/catalogue";
import Shop from "../second-hand-laptop/Shop";
import { Stores, Support, reviews } from "../second-hand-laptop/Services";
import { Reviews } from "../second-hand-laptop/GuideTools";
import { Heading, Icon } from "../second-hand-laptop/UI";
import { money } from "../second-hand-laptop/inventory.mjs";
import { Introduction, BuyingGuide, AfterSales, Closing } from "./BuyingGuide";
import guide from "./shopping.json";
import faqs from "./faqs.json";
import s from "../second-hand-laptop/guide.module.css";
import c from "./refurbished.module.css";

export const dynamic = "force-dynamic";
const WHATSAPP_HREF =
  "https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20want%20to%20know%20more%20about%20buying%20a%20refurbished%20laptop.";

const canonical = "https://www.laptopex.com/why-buy-refurbished-laptop/";
const title = "Buy Refurbished Laptops Online in India at Best Price | LaptopEx";
const description =
  "Buy refurbished laptops online in India at LaptopEx. Compare tested laptops by price, processor, RAM and storage, and check warranty and delivery options.";
const image = "https://www.laptopex.com/lp/refurbished/hero.webp";

export const metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical },
  robots: { index: true, follow: true },
  openGraph: { title, description, url: canonical, type: "website", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

const schema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://www.laptopex.com/" },
        { "@type": "ListItem", position: 2, name: "Buy Refurbished Laptops Online", item: canonical },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer.map((part) => part.label ?? part).join("") },
      })),
    },
  ],
};

function Hero({ minimum }) {
  return (
    <header className={c.hero}>
      <div className={s.wrap}>
        <div className={c.copy}>
          <nav aria-label="Breadcrumb" className={s.crumb}>
            <a href="/">Home</a>
            <span>/</span>
            <span aria-current="page">Buy Refurbished Laptops Online</span>
          </nav>
          <div className={s.eyebrow}>LaptopEx Buyer’s Guide</div>
          <h1>
            Buy Refurbished <span>Laptops Online</span>
          </h1>
          <p>
            Got work to finish, classes to attend, or a laptop that simply needs replacing? Start with
            what you need—not what costs the most. A refurbished laptop can give you the performance,
            features, and everyday reliability you’re looking for while helping you stay within your
            budget.
          </p>
          <div className={s.actions}>
            <a className={s.primary} data-hero="shop" href={minimum ? "#laptops" : "/store/"}>
              Shop Refurbished Laptops <Icon name="arrow" size={17} />
            </a>
            <a className={s.secondary} data-hero="finder" href={minimum ? "#finder" : "/contact/"}>
              <Icon name="spark" size={17} />
              Find My Perfect Laptop
            </a>
          </div>
          {minimum > 0 && (
            <div className={s.start}>
              From <b>{money(minimum)}</b>
              <a data-hero="budget" href="#budget">
                Explore by budget <Icon name="down" size={16} />
              </a>
            </div>
          )}
        </div>
        <div className={c.scene}>
          <picture>
            <source
              media="(max-width:760px)"
              srcSet="/lp/refurbished/mobile-sm.webp 540w, /lp/refurbished/mobile.webp 840w"
              sizes="100vw"
            />
            <img
              width="1440"
              height="960"
              alt="Silver business laptop on a sunlit desk with a mountain landscape on screen"
              fetchPriority="high"
              loading="eager"
              src="/lp/refurbished/hero.webp"
              srcSet="/lp/refurbished/hero-sm.webp 900w, /lp/refurbished/hero.webp 1440w"
              sizes="(max-width: 760px) 100vw, (max-width: 1460px) 48vw, 660px"
            />
          </picture>
          <a href="#inspection" className={c.seal} data-hero="inspection">
            <Icon name="shield" size={21} />
            40-point quality check <Icon name="arrow" size={16} />
          </a>
        </div>
        <div className={c.assurance}>
          <a href="#certification">
            <Icon name="checkCircle" />
            ISO 9001:2015
          </a>
          <a href="/3-year-warranty/">
            <Icon name="shield" />
            On-site warranty options
          </a>
          <a href="/20-day-return-policy/">
            <Icon name="truck" />
            20-day return policy
          </a>
          <a
            href={WHATSAPP_HREF}
            data-laptopex-whatsapp-link="1"
            data-hero="whatsapp"
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="phone" />
            Chat on WhatsApp
          </a>
        </div>
      </div>
    </header>
  );
}

export default async function RefurbishedLaptopGuidePage() {
  const [products, feedback] = await Promise.all([catalogue(), reviews()]);
  const stock = products.length > 0;
  const minimum = stock ? Math.min(...products.map((p) => p.offers[0].price)) : 0;
  return (
    <>
      <WebsiteHeader />
      <Shop
        products={products}
        hasReviews={feedback.length > 0}
        header={<Hero minimum={minimum} />}
        guide={guide}
        introduction={<Introduction />}
      >
        <BuyingGuide stock={stock} />
        <>
          <AfterSales stock={stock} />
          <Reviews reviews={feedback} />
          <Stores />
          <section id="faq" className={s.faq}>
            <div className={s.wrap}>
              <Heading label="Common questions">
                Frequently Asked Questions About Refurbished Laptops
              </Heading>
              <div>
                {faqs.map(({ question, answer }) => (
                  <details key={question}>
                    <summary>
                      <h3>{question}</h3>
                    </summary>
                    <p>
                      {answer.map((part, i) =>
                        part.href ? (
                          <a key={i} href={part.href}>
                            {part.label}
                          </a>
                        ) : (
                          part
                        ),
                      )}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </section>
          <Support whatsapp={WHATSAPP_HREF} />
          <Closing />
        </>
      </Shop>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
      />
      <WebsiteFooter className="mt-0" />
    </>
  );
}
