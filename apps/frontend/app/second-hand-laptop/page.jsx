import WebsiteHeader from "@/components/public/layout/WebsiteHeader";
import WebsiteFooter from "@/components/public/layout/WebsiteFooter";
import s from "./guide.module.css";
import schema from "./schema.json";

import { GBP_LISTINGS } from "@/config/gbp-listings";
import { fetchFromApi } from "@/utils/serverApi";
import { catalogue } from "./catalogue";
import { Photo, Icon, Heading, ids } from "./UI";
import Shop from "./Shop";
import { Checklist, Inspection, Journey, Reviews } from "./GuideTools";

export const dynamic = "force-dynamic";
const title = "2nd Hand Laptop Online – Buy Tested Used Laptops | LaptopEx";
const description =
  "Buy a 2nd hand laptop online from Laptopex. Tested Dell, HP and Lenovo pre-owned laptops with detailed specs, fair prices and warranty details before you buy.";
const url = "https://www.laptopex.com/second-hand-laptop/";
const image = "https://www.laptopex.com/lp/preowned/hero.webp";
export const metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: url },
  openGraph: { type: "website", title, description, url, images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

async function reviews() {
  const source = await fetchFromApi("/api/google-reviews?limit=8&placement=home", {
    next: { revalidate: 3600 },
  }).catch(() => null);
  return (source?.reviews || [])
    .filter((r) => r.isApproved && r.text && r.rating > 0 && r.rating <= 5)
    .map(({ id, name, text, rating }) => ({ id, name, text, rating }));
}

function Trust({ stock }) {
  return (
    <>
      <section id={ids.trust} className={s.trust}>
        <div className={s.wrap}>
          <div className={s.split}>
            <Photo
              name="testing"
              alt="Illustration of a technician inspecting laptop ports and hinges"
              className={s.rounded}
            />
            <div>
              <Heading label="Quality and support">Why Buy a 2nd Hand Laptop from Laptopex?</Heading>
              <p>
                A second-hand laptop doesn’t have to mean a compromise on quality or performance. At
                Laptopex we check, test, and sell all our devices so you can buy the used laptop you want
                with confidence. The best performance and peace of mind come from reliable brands like HP,
                Dell and Lenovo.
              </p>
              <p>
                Laptopex knows your investment objectives and provides detailed product specifications,
                competitive prices and extended warranties. With so many options you can find the right
                used laptop for your budget and needs.
              </p>
            </div>
          </div>
          <div className={s.benefits}>
            <div>
              <Icon name="checkCircle" size={26} />
              <p>Buy with confidence: Every laptop is tested and inspected before being sold.</p>
            </div>
            <div>
              <Icon name="budget" size={26} />
              <p>Save more: Get the high-end performance and feature at a competitive price</p>
            </div>
            <div>
              <Icon name="laptop" size={26} />
              <p>Find the right fit: You can choose from only trusted brands and models.</p>
            </div>
            <div>
              <Icon name="briefcase" size={26} />
              <p>Match your needs Best laptops for work, business, study, gaming and daily use.</p>
            </div>
            <div>
              <Icon name="chip" size={26} />
              <p>
                Pick your specs: Compare details of models such as various processors, storage and
                configurations.
              </p>
            </div>
            <div>
              <Icon name="shield" size={26} />
              <p>Know Your Coverage: Read warranty (if any) and support information before you buy.</p>
            </div>
          </div>
          <details>
            <summary>More about buying from Laptopex</summary>
            <p>
              We stand by our laptops at Laptopex to be right for you at a fair price. Every laptop goes
              through quality testing mostly before being listed on the website. Laptopex has a wide range
              of used laptops online from many different manufacturers, each with their own individual
              specifications and features. Laptopex is the most reliable and cost-effective shopping site.
              Other second hand local vendors or random websites usually don’t have the complete
              specifications, warranties and support.
            </p>
          </details>
          <div className={s.actions}>
            <a className={s.primary} href={stock ? "#laptops" : "/store/"}>
              Explore 2nd Hand Laptops <Icon name="arrow" />
            </a>
            <a className={s.link} href="/support/">
              After-sales support <Icon name="arrow" size={16} />
            </a>
          </div>
        </div>
      </section>
      <section className={s.wrap} id={ids.confidence}>
        <Heading label="A closer look">Buy 2nd Hand Laptop Online with Confidence</Heading>
        <p className={s.intro}>
          A second hand laptop online could be a smarter choice if you follow a proper process. A few
          simple checks before you buy can help you know exactly what you’re getting, and ensure your
          laptop delivers the quality you need.
        </p>
        <Inspection />
        <div className={s.confidence}>
          <details>
            <summary>
              <h3>1. Check Laptop Condition</h3>
            </summary>
            <p>
              Do not just believe only what you see. Do a proper physical inspection of the body, display,
              screen, keyboard, touchpad, ports and the battery health to know how the laptop is faring.
              Check the following:
            </p>
            <ul>
              <li>Physical condition</li>
              <li>Display</li>
              <li>Keyboard and touchpad</li>
              <li>Ports</li>
              <li>Battery condition</li>
            </ul>
          </details>
          <details>
            <summary>
              <h3>2. Compare Specifications</h3>
            </summary>
            <p>
              Right laptop specifications will give you right user experience. Also, make sure you check
              the processor, storage type, graphics and operating system to ensure the laptop can cope
              with your workload.
            </p>
            <p>Things to check:</p>
            <ul>
              <li>Processor</li>
              <li>RAM</li>
              <li>SSD/HDD</li>
              <li>Display size</li>
              <li>Graphics</li>
              <li>Operating system</li>
            </ul>
          </details>
          <details>
            <summary>
              <h3>3. Check Warranty and Return Policy</h3>
            </summary>
            <p>
              Before opting to buy a secondhand laptop, it’s important to know what warranty is included.
              Check the warranty details and check the <a href="/20-day-return-policy/">return policy</a>{" "}
              to know what kind of help you will get after the purchase.
            </p>
            <p>Things to check:</p>
            <ul>
              <li>Warranty coverage</li>
              <li>Return/replacement terms</li>
              <li>After-sales support</li>
            </ul>
          </details>
        </div>
      </section>
      <Checklist shop={stock} />
      <section className={s.wrap} id={ids.versus}>
        <div className={s.split}>
          <div>
            <Heading label="Compare your options">2nd Hand Laptop vs New Laptop</Heading>
            <p>
              Compare the specifications of laptops with your requirements at Laptopex and buy best second
              hand laptops online
            </p>
            <Photo
              name="studio"
              alt="Two thin business laptops with brushed metal cases"
              className={s.rounded}
            />
          </div>
          <div className={s.tableBox}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Factor</th>
                  <th scope="col">2nd Hand Laptop</th>
                  <th scope="col">New Laptop</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Price</th>
                  <td>More affordable</td>
                  <td>Higher</td>
                </tr>
                <tr>
                  <th scope="row">Performance</th>
                  <td>Depends on model/specifications</td>
                  <td>Latest models available</td>
                </tr>
                <tr>
                  <th scope="row">Budget</th>
                  <td>Suitable for limited budgets</td>
                  <td>Requires higher investment</td>
                </tr>
                <tr>
                  <th scope="row">Value</th>
                  <td>Good value for selected models</td>
                  <td>Long-term latest hardware</td>
                </tr>
                <tr>
                  <th scope="row">Availability</th>
                  <td>Previous-generation premium models may be affordable</td>
                  <td>Mostly current models</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}

function Stores() {
  return (
    <section className={s.wrap} id="stores">
      <Heading label="Prefer to check before you buy?">Visit Our Stores</Heading>
      <div className={s.stores}>
        {["noida", "gurgaon", "bangalore"].map((key) => {
          const place = GBP_LISTINGS[key];
          const city = key[0].toUpperCase() + key.slice(1);
          const directions =
            "https://www.google.com/maps/dir/?api=1&destination=" +
            encodeURIComponent(place.name) +
            "&destination_place_id=" +
            place.placeId;
          return (
            <article key={key}>
              <h3>
                <Icon name="pin" size={22} />
                {city}
              </h3>
              <address>
                {place.streetAddress}, {place.addressLocality}, {place.addressRegion} {place.postalCode}
              </address>
              <p>
                {place.openingHours === "Mo-Sa 11:00-19:30"
                  ? "Mon–Sat · 11 am – 7:30 pm"
                  : place.openingHours}
              </p>
              <a className={s.link} href={"tel:" + place.telephone.replace(/-/g, "")}>
                <Icon name="phone" size={17} />
                Call store · {place.telephone}
              </a>
              <a
                className={s.secondary}
                href={directions}
                data-directions={city}
                target="_blank"
                rel="noreferrer"
              >
                Get directions <Icon name="arrow" size={17} />
              </a>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function More({ stock, feedback }) {
  return (
    <>
      <section className={s.wrap} id={ids.investment}>
        <div className={s.investment}>
          <div>
            <Heading label="Value for money">Why a 2nd Hand Laptop Can Be a Smart Investment</Heading>
            <p>
              Get the best-value laptop without being hard on your pocket. If you&apos;re on a tight
              budget, but still want a high-quality laptop with powerful specs and a reasonable price tag,
              try buying a used model. Whether you&apos;re a student or run a business, you&apos;ll need
              to choose the finest solution to meet your specific needs. Shop online for the best value in
              second-hand laptops that have constant performance, useful features and enduring value for
              your budget while having a lower rate of depreciation than new laptops.
            </p>
            <div className={s.actions}>
              <a href={stock ? "#laptops" : "/store/"} className={s.primary}>
                Explore laptops <Icon name="arrow" />
              </a>
              <a className={s.link} href="/corporates/">
                Explore corporate solutions <Icon name="arrow" size={16} />
              </a>
            </div>
          </div>
          <Photo name="business" alt="A professional working remotely on a business laptop" />
        </div>
      </section>
      <Journey shop={stock} />
      <Reviews reviews={feedback} />
      <Stores />
      <section id={ids.faqs} className={s.faq}>
        <div className={s.wrap}>
          <Heading label="Common questions">Frequently Asked Questions About 2nd Hand Laptops</Heading>
          <div>
            <details>
              <summary>
                <h3>What is a 2nd hand laptop?</h3>
              </summary>
              <p>
                A 2nd hand laptop is a previously owned device that is given up for resale after being
                physically inspected and checked for functionality. Laptopex offers the best 2nd hand
                laptops online from popular brands.
              </p>
            </details>
            <details>
              <summary>
                <h3>Is buying a 2nd hand laptop a good idea?</h3>
              </summary>
              <p>
                Yes. Get the most premium models with optimum performance and useful specs priced less
                than new laptops. Based on price and needs, you can buy pre-owned laptops at Laptopex.
              </p>
            </details>
            <details>
              <summary>
                <h3>Where can I buy a 2nd hand laptop online?</h3>
              </summary>
              <p>
                Buy 2nd hand laptops online at Laptopex with confidence. Detailed product information and
                specifications, get access to our wide range of laptops and select the most appropriate
                device of your choice. With additional applicable <a href="/3-year-warranty/">warranty</a>{" "}
                coverage and return policy, buy a 2nd hand laptop without any doubt.
              </p>
            </details>
            <details>
              <summary>
                <h3>How do I choose the best 2nd hand laptop?</h3>
              </summary>
              <p>
                Initially identify your needs and estimate your budget before comparing the hardware,
                software, storage, RAM, battery life, and overall performance of the laptops. Explore and
                compare our quality-tested 2nd-hand laptops at Laptopex. Choose the model that meets your
                needs.
              </p>
            </details>
            <details>
              <summary>
                <h3>What should I check before buying a 2nd hand laptop?</h3>
              </summary>
              <p>A few things to check:</p>
              <ul>
                <li>Processor: Generation, model, and performance level</li>
                <li>RAM: Capacity and upgrade options</li>
                <li>OS: Installed version and software compatibility</li>
                <li>Storage: Type of SSD/HDD</li>
                <li>Battery: Battery health and backup</li>
                <li>Display: Size, resolution, and screen condition</li>
                <li>Ports: HDMI, USB, charging, audio, and connectivity</li>
                <li>Condition: Keyboard, touchpad, body, and display</li>
                <li>Warranty: Applicable warranty coverage and return policy</li>
              </ul>
              <p>
                At Laptopex, you can compare a device’s specifications with your requirements to choose
                the best second hand laptop online.
              </p>
            </details>
            <details>
              <summary>
                <h3>Are 2nd hand laptops tested before sale?</h3>
              </summary>
              <p>
                Yes. All the laptops listed on the official website at Laptopex are quality tested and
                inspected physically; it ensures optimum performance, functionality, and excellent value
                for the money you paid.
              </p>
            </details>
            <details>
              <summary>
                <h3>Can I buy a 2nd hand laptop with a warranty?</h3>
              </summary>
              <p>
                Yes. At Laptopex, buy a second-hand laptop with peace of mind because eligible laptops
                come with warranties. Please check the product listing for warranty, coverage, and
                conditions before buying.
              </p>
            </details>
            <details>
              <summary>
                <h3>Which brand is best for a 2nd hand laptop?</h3>
              </summary>
              <p>
                Dell, HP, and Lenovo are trusted brands with best features and performance. Laptopex has
                huge inventory from all these brands making it easier for you to find the right
                combination of price, performance, and specification to suit your work requirements.
              </p>
            </details>
            <details>
              <summary>
                <h3>Is a 2nd hand laptop suitable for office work?</h3>
              </summary>
              <p>
                Yes, if you are looking for a laptop to do a regular office work system integrated with
                Intel Core i3/i5 processors, 8GB-16GB RAM and SSD storage can be good choices. Laptops of
                this configuration will be helpful to perform various office tasks including MS Office,
                emailing, spreadsheets, browsing, video calls, and even multitasking.
              </p>
            </details>
            <details>
              <summary>
                <h3>What is the difference between refurbished and 2nd hand laptops?</h3>
              </summary>
              <p>
                A 2nd hand laptop can be any previously owned device, while a refurbished laptop typically
                undergoes proper testing, cleaning, servicing, or repairs before putting up for resale.
                Check Laptopex to get the best laptop you need.
              </p>
            </details>
          </div>
        </div>
      </section>
      <section className={s.support}>
        <div className={s.wrap}>
          <div>
            <Heading label="Still have questions?">Talk to Our Laptop Expert</Heading>
            <div className={s.actions}>
              <a className={s.primary} data-laptopex-enquiry-trigger="1" href="/contact/">
                Get expert assistance <Icon name="arrow" />
              </a>
              <a
                href="https://wa.me/918826297962?text=Hi%20LaptopEx%2C%20I%20need%20help%20choosing%20a%20laptop"
                className={s.link}
                data-laptopex-whatsapp-link="1"
                target="_blank"
                rel="noreferrer"
              >
                Chat on WhatsApp <Icon name="arrow" size={16} />
              </a>
            </div>
          </div>
          <Photo name="expert" alt="A shopper discussing laptop options by phone" />
        </div>
      </section>
    </>
  );
}
export default async function Guide() {
  const [products, feedback] = await Promise.all([catalogue(), reviews()]);
  const stock = products.length > 0;
  return (
    <>
      <WebsiteHeader />
      <Shop products={products} hasReviews={feedback.length > 0}>
        <Trust stock={stock} />
        <More stock={stock} feedback={feedback} />
      </Shop>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
      />
      <WebsiteFooter className="mt-0" />
    </>
  );
}
