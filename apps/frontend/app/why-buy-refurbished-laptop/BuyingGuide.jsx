import { Checklist, Inspection, Journey } from "../second-hand-laptop/GuideTools";
import { Heading, Icon, Photo } from "../second-hand-laptop/UI";
import s from "../second-hand-laptop/guide.module.css";
import c from "./refurbished.module.css";

const CERTIFICATE_URL = "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

const CHECK_STAGES = [
  {
    number: 1,
    title: "Hardware Inspection",
    points: [
      "Motherboard, RAM, SSD/HDD health check",
      "Processor performance and thermal test",
      "Port-by-port testing (USB, HDMI, audio, LAN)",
    ],
  },
  {
    number: 2,
    title: "Display & Physical Grading",
    points: [
      "Screen tested for dead pixels, backlight bleed, discolouration",
      "Hinges, chassis and body condition graded honestly",
      "Keyboard and trackpad key-by-key response test",
    ],
  },
  {
    number: 3,
    title: "Battery & Power",
    points: [
      "Battery health percentage measured and recorded",
      "Charging cycle and adapter compatibility test",
      "Batteries below our health threshold are replaced, not resold",
    ],
  },
  {
    number: 4,
    title: "Software & Data Safety",
    points: [
      "Complete data wipe of the previous owner's data",
      "Fresh OS installation and driver setup",
      "Final performance run before packing",
    ],
  },
];

const GRADE_STEPS = [
  {
    number: 1,
    title: "Sourced",
    text: "Laptops sourced from verified corporate and enterprise channels, not random resale markets.",
  },
  {
    number: 2,
    title: "Tested & Verified",
    text: "Every unit is tested by certified technicians. Batteries below our health threshold are replaced with OEM cells.",
  },
  {
    number: 3,
    title: "Graded Honestly",
    text: "Each unit gets a clear condition grade, and cosmetic marks are disclosed upfront in the listing.",
  },
  {
    number: 4,
    title: "Sealed & Dispatched",
    text: "Only units that clear the full check are packed and shipped to you.",
  },
];

const ISO_CARDS = [
  {
    title: "Documented, Repeatable Processes",
    text: "Our testing, repair and dispatch steps follow a defined system, not one technician's habits.",
  },
  {
    title: "Independently Audited",
    text: "Certification isn't self-declared. It's granted and reviewed by an external certification body.",
  },
  {
    title: "Accountability Built In",
    text: "Complaints, returns and service requests are tracked and reviewed as part of the standard, not handled ad hoc.",
  },
];

const COMPARISON_ROWS = [
  {
    feature: "Chassis",
    commercial: "Magnesium alloy or aluminium, reinforced",
    consumer: "Mostly plastic",
  },
  {
    feature: "Durability testing",
    commercial: "Drop, temperature and dust testing (varies by model)",
    consumer: "Basic testing",
  },
  { feature: "Keyboard", commercial: "Spill-resistant, longer key travel", consumer: "Standard" },
  {
    feature: "Security",
    commercial: "TPM chip, fingerprint and smart-card options",
    consumer: "Rarely included",
  },
  {
    feature: "Parts availability",
    commercial: "Long — driven by corporate fleet contracts",
    consumer: "Short",
  },
  {
    feature: "Serviceability",
    commercial: "Designed to be opened and repaired",
    consumer: "Often sealed or glued",
  },
];

const WINDOWS_STEPS = [
  "Open Settings",
  "Go to System, then Activation",
  "It should read: Windows is activated",
];

const PROTECTION_BLOCKS = [
  {
    title: "3-Year On-Site Warranty",
    text: "Choose an eligible listing with three years of service at your doorstep. Some configurations have a one-year warranty.",
    href: "/3-year-warranty/",
  },
  {
    title: "20-Day Return & Replacement",
    text: "Used it for a few days and changed your mind? Request a refund or replacement within 20 days. The laptop must be free of physical damage and meet the return conditions.",
    href: "/20-day-return-policy/",
  },
  {
    title: "Pay After Delivery",
    text: "Check the laptop with our executive at your door in Delhi NCR and Bangalore, and pay only if you're satisfied. No advance, no risk.",
    href: "/pay-after-delivery/",
  },
  {
    title: "All Over India Service Center",
    text: "90+ service partners nationwide, so support follows you even if you move cities.",
    href: "/all-india-service-center/",
  },
];

function EditorialPhoto({ name, alt }) {
  const path = "/lp/refurbished/" + name;
  return (
    <img
      className={s.rounded}
      width="1080"
      height="720"
      loading="lazy"
      decoding="async"
      alt={alt}
      sizes="(max-width:760px) 95vw, 600px"
      srcSet={path + "-sm.webp 540w, " + path + ".webp 1080w"}
      src={path + ".webp"}
    />
  );
}
export function Introduction() {
  return (
    <section className={`${s.wrap} ${c.introduction}`} id="what-is-a-refurbished-laptop">
      <div className={s.split}>
        <div>
          <Heading label="From first use to resale">What Is a Refurbished Laptop?</Heading>
          <p>
            A refurbished laptop is a laptop that has been used or returned, checked, tested and
            refurbished for resale. It is important to understand how to shop for refurbished laptops
            online before making a purchase. Laptopex tests the refurbished devices for hardware
            functionality including display, keyboard, ports, storage, battery and connectivity.
          </p>
          <p>
            The laptop is cleaned and prepared, parts are replaced if necessary. The operating system and
            other required software are also checked to make sure that they are working properly. The
            device is subject to final quality inspection prior to listing. This process helps the
            customer to find refurbished laptops of quality at an affordable price.
          </p>
          <details>
            <summary>
              <h3>Is a Refurbished Laptop Actually Worth It?</h3>
            </summary>
            <p>
              The honest answer is: it depends entirely on who refurbished it. A laptop that&apos;s been
              wiped, tested, repaired with proper parts and re-verified is a genuinely good buy &mdash;
              you get a machine built for business use at a fraction of its original price. A laptop
              that&apos;s been cleaned up and resold with no real testing is a gamble, and that&apos;s
              what most people are actually afraid of.
            </p>
            <p>
              That difference is the whole point of this page. Below is exactly what we do, in the order
              we do it, so you can judge for yourself rather than taking our word for it.
            </p>
          </details>
        </div>
        <div className={c.figure}>
          <EditorialPhoto
            name="bench"
            alt="Illustration of a technician checking a laptop display and hinge"
          />
          <a href="#inspection" className={s.primary}>
            See the quality checks <Icon name="down" size={17} />
          </a>
        </div>
      </div>
    </section>
  );
}
function Reasons() {
  return (
    <section id="why-buy-refurbished-laptops-online" className={s.trust}>
      <div className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Value and performance">Why Buy Refurbished Laptops Online?</Heading>
            <p>
              It’s not just about whether a laptop is brand new, it’s about what it can do for you.
              Buying refurbished laptops online gives you an opportunity to get hold of capable laptops
              for less while choosing the specs and features you actually need. All refurbished devices
              are tested and checked for reliability at Laptopex before they are sold. Shop Brands,
              Specifications, Condition, Pricing, Available Warranty so that you can make a more
              confident decision.
            </p>
            <Photo
              name="business"
              alt="Professional working remotely on a business laptop"
              className={s.rounded}
            />
          </div>
          <div>
            <details open>
              <summary>
                <h3>Save Money Compared with New Laptops</h3>
              </summary>
              <p>
                Refurbished laptops are normally less expensive than brand new models with similar specs,
                so you will be able to stay in your budget. They also offer students, professionals and
                businesses a cheaper option, with better specifications for the same money.
              </p>
            </details>
            <details>
              <summary>
                <h3>Get Better Specifications for Your Budget</h3>
              </summary>
              <p>
                Depending on availability, refurbished models can give you access to higher RAM, faster
                processors, larger SSD storage, and premium or business-class laptops at a lower price
                than buying comparable new hardware. Compare configurations to find the specifications
                that match your workload without paying for features you don’t need.
              </p>
            </details>
            <details>
              <summary>
                <h3>Access a Wide Range of Laptop Brands</h3>
              </summary>
              <p>
                Compare refurbished laptops by brand, including Dell, HP and Lenovo when available. Check
                the processor, RAM, SSD storage and display to balance price and performance. Select the
                brand and configuration that best fits your needs and budget.
              </p>
            </details>
            <details>
              <summary>
                <h3>Quality-Checked Device</h3>
              </summary>
              <p>
                Refurbished laptops are tested and inspected for the basic hardware and features such as
                display, keyboard, storage, battery, ports, connectivity and operating system before
                being put for sale. This painstaking process means you can buy with more confidence.
              </p>
            </details>
            <details>
              <summary>
                <h3>Suitable for Different Requirements</h3>
              </summary>
              <p>
                If you need a laptop to work in the office, for business, for online classes, for
                telecommuting, for browsing or for professional applications, you can choose a
                refurbished laptop with the right processor, RAM, SSD and configuration for your
                workload.
              </p>
            </details>
            <details>
              <summary>
                <h3>More Sustainable Choice</h3>
              </summary>
              <p>
                Buying a refurbished laptop is a way to get a useful piece of technology and give a
                device that already exists a new life. A clever method to cut down on e-waste without
                sacrificing your daily computing needs.
              </p>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}

function Quality() {
  return (
    <>
      <section id="inspection" className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Before a laptop goes on sale">
              Every Laptop Passes a 40-Point Quality Check
            </Heading>
            <p>
              Refurbished doesn&apos;t mean second-rate. Every laptop we sell is stripped down, tested,
              repaired and re-verified by certified technicians &mdash; so what you receive works like it
              should.
            </p>
            <EditorialPhoto
              name="inside"
              alt="Illustrative close-up of a laptop motherboard, fan, heat pipe and battery"
            />
          </div>
          <div className={c.stages}>
            {CHECK_STAGES.map((stage) => (
              <details key={stage.number} open={stage.number === 1}>
                <summary>
                  <span>0{stage.number}</span>
                  <h3>{stage.title}</h3>
                </summary>
                <ul>
                  {stage.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </div>
        <Inspection />
      </section>
      <section id="grading" className={c.grading}>
        <div className={s.wrap}>
          <Heading label="From sourcing to dispatch">How We Grade Our Laptops</Heading>
          <div className={c.process}>
            {GRADE_STEPS.map((step) => (
              <article key={step.number}>
                <span>0{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section id="certification" className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Quality management">ISO 9001:2015 Certified</Heading>
            <p>
              Anyone can claim quality. We&apos;re independently certified against ISO 9001:2015, an
              international standard for quality management systems &mdash; audited, documented, and
              verifiable.
            </p>
            <p>
              <strong>Want to verify our certification yourself?</strong> View the full certificate,
              including certificate number and validity.
            </p>
            <div className={s.actions}>
              <a
                className={s.secondary}
                href={CERTIFICATE_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Certificate <Icon name="arrow" />
              </a>
              <small>PDF · 0407202636750QRA</small>
            </div>
          </div>
          <div className={c.standards}>
            {ISO_CARDS.map((card) => (
              <article key={card.title}>
                <Icon name="checkCircle" size={24} />
                <div>
                  <h3>{card.title}</h3>
                  <p>{card.text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
function Commercial() {
  return (
    <section id="commercial" className={s.tinted}>
      <div className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Built for work">Commercial Series Laptops, Not Consumer Models</Heading>
            <p>
              Consumer laptops are built to hit a price on a retail shelf. Commercial-series laptops
              &mdash; Dell Latitude, HP EliteBook, Lenovo ThinkPad &mdash; are built for companies buying
              hundreds at a time, which changes almost everything about how they&apos;re made. Tougher
              chassis materials, stronger hinges, spill-resistant keyboards, business security features,
              and parts that stay available for years.
            </p>
            <p>
              That last point is why they&apos;re worth refurbishing at all. A refurbished consumer
              laptop starts from a machine never built to outlast its warranty. A refurbished commercial
              laptop starts from one designed to run full working days for years, in an office that
              expected to repair it rather than replace it.
            </p>

            <p>
              We import these laptops directly from corporate and enterprise fleets in the US and UK
              &mdash; commercial-series machines retired from business use, not consumer resale stock.
            </p>
          </div>
          <div>
            <div className={s.tableBox}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col">Commercial Series</th>
                    <th scope="col">Typical Consumer Laptop</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <th scope="row">{row.feature}</th>
                      <td>{row.commercial}</td>
                      <td>{row.consumer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small>Specific features vary by model and generation.</small>
          </div>
        </div>
        <div className={c.hardware}>
          <details>
            <summary>
              <h3>Genuine Parts, No Cheap Substitutes</h3>
            </summary>
            <p>
              The cheapest way to refurbish a laptop is to fit the cheapest available part and move on.
              We take a different route: we&apos;d rather source a good laptop than patch up a bad one.
              Most units we take in don&apos;t need component replacement at all &mdash; that&apos;s a
              sourcing decision, not a repair shortcut.
            </p>
            <p>
              The one part that does get replaced when needed is the battery. If it falls below our
              health threshold, it&apos;s swapped for an OEM battery, not a cheap third-party cell
              &mdash; because a weak battery is the fastest way to make a good laptop feel old.
            </p>
          </details>
          <details>
            <summary>
              <h3>Genuine Windows, Activated and Ready</h3>
            </summary>
            <p>
              Check the Windows edition with your selected model and confirm that it arrives activated.
              For a laptop listed with Windows 10 Pro, ask whether the hardware supports Windows 11 and
              check upgrade eligibility through Windows Update.
            </p>
            <ul>
              {[
                "No activation warnings or locked-out personalisation settings",
                "Compliance — businesses can't run unlicensed operating systems through an audit",
                "Stability — cracked activation tools tend to break after updates",
                "A clear upgrade path to Windows 11 on eligible models",
              ].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <h4>Check it yourself</h4>
            <ol>
              {WINDOWS_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p>
              With Pay After Delivery at eligible locations, our executive stays with you at delivery.
              Check this before you pay.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
function Choosing({ stock }) {
  return (
    <>
      <section id="how-to-choose-the-best-refurbished-laptop" className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Match the specifications to your work">
              How to Choose the Best Refurbished Laptop
            </Heading>
            <p>
              It’s not just a price comparison. If you’re buying a quality refurbished laptop, use this
              handy checklist to make sure you get the right laptop for you and your budget.
            </p>
            <p>
              Are you prepared to make a comparison? Shop for certified refurbished laptops and find a
              configuration that suits your work, performance needs and budget.
            </p>
            <div className={s.actions}>
              <a className={s.primary} href={stock ? "#finder" : "/store/"}>
                Find My Perfect Laptop <Icon name="arrow" />
              </a>
            </div>
          </div>
          <div>
            <details open>
              <summary>
                <h3>Check the Processor</h3>
              </summary>
              <p>
                Verify the processor model and generation. Depending on generation and work load, Intel
                Core i5/i7 or AMD Ryzen 5/7 can be good for multitasking and demanding work.
              </p>
            </details>
            <details>
              <summary>
                <h3>Choose the Right RAM</h3>
              </summary>
              <p>Match your RAM to your usage:</p>
              <ul>
                <li>Simple tasks: 4GB-8GB</li>
                <li>Office Work: 8GB</li>
                <li>Multitasking: 8GB-16GB</li>
                <li>Professional workloads: 16GB-32GB+</li>
              </ul>
            </details>
            <details>
              <summary>
                <h3>Look for Storage SSD</h3>
              </summary>
              <p>
                Check the type of storage and its capacity. Booting up and loading apps is quicker with
                an SSD than with an HDD. Choose 256GB, 512GB or 1TB based on the files and apps you own.
              </p>
            </details>
            <details>
              <summary>
                <h3>Check Laptop Condition</h3>
              </summary>
              <p>
                Look at the product details carefully. Check the screen, keyboard, trackpad, body, hinges
                and ports for signs of damage and check that key functions have been tested.
              </p>
            </details>
            <details>
              <summary>
                <h3>Check Battery Condition</h3>
              </summary>
              <p>
                Check the health, capacity and cycle count of battery stats. That can give you an idea of
                how well the battery is going to perform before you buy it.
              </p>
            </details>
            <details>
              <summary>
                <h3>Review Warranty & Refund Policy</h3>
              </summary>
              <p>
                Do check the warranty and return policy properly. Check coverage period, exclusions,{" "}
                <a href="/20-day-return-policy/">return window and replacement process</a> to get a feel
                for the support you might receive.
              </p>
            </details>
          </div>
        </div>
      </section>
      <Checklist
        shop={stock}
        id="what-should-you-check-before-buying-a-refurbished-laptop"
        title="What Should You Check Before Buying a Refurbished Laptop?"
        intro={
          <>
            Choosing the best refurbished laptop isn’t only about getting the best value. If you want to
            buy a refurbished laptop online, make a thorough research of device specs, condition and
            support options. This simple checklist is a way to compare quality refurbished laptops, to
            find one that fits your everyday needs.
          </>
        }
        checklist={[
          [
            "Processor & generation",
            <>
              Review the model and generation of the refurbished laptop. For multitasking performance and
              modern applications, then the best processors are the AMD Ryzen and Intel Core.
            </>,
          ],
          [
            "Random Access Memory",
            <>
              Know your laptop's real use. 8GB RAM is enough for everyday work, browsing and office
              applications, but 16GB is a better option if you are a heavy multitasker.
            </>,
          ],
          [
            "Storage SSD/HDD",
            <>
              Check the storage type and size. A SSD will speed up your computer’s boot time and apps
              will load quicker. It is contingent upon how many files, apps, and media you need to store
              at the right capacity for you.
            </>,
          ],
          [
            "Display",
            <>
              Check the size and resolution of the display and the condition of the display. Size: Make
              sure it is comfortable for your work, study or entertainment needs.
            </>,
          ],
          [
            "Battery Condition",
            <>
              When you’re working away from a charger, battery performance is important. See what the
              battery health information says and what you can expect from a refurbished device.
            </>,
          ],
          [
            "Physical Condition",
            <>
              Refurbished laptops may exhibit signs of wear and tear. For details on scratches, dents,
              marks or other cosmetic wear please refer to the product description. Make sure the
              keyboard, touchpad, buttons and gestures all perform well. You will be working with these
              parts on a regular basis.
            </>,
          ],
          [
            "Ports and connectivity",
            <>
              Check USB, HDMI, audio, charging, Wi-Fi and Bluetooth port. The laptop ports need support
              for all your accessories and peripherals.
            </>,
          ],
          [
            "Operating System",
            <>
              Check the version of the operating system installed. Make sure the operating system has
              been activated and it’s compatible with the software and apps you use on a daily basis.
            </>,
          ],
          [
            "Warranty",
            <>
              When purchasing refurbished laptop products online, please make sure to review the warranty
              period, coverage, exclusions and the claim process. Buying something, warranty protection
              can be worth the buy.
            </>,
          ],
          [
            "Return/Exchanges Policy",
            <>
              Please read carefully terms of return or replacement. If the laptop does not meet your
              expectations, check the <a href="/20-day-return-policy/">period for returns</a> and the
              conditions under which it can be returned.
            </>,
          ],
          [
            "Seller Reputation",
            <>
              When looking for the best refurbished laptops site don’t just go for price. Look at the
              product information, testing process,{" "}
              <a href="/all-india-service-center/">customer support</a> and overall buying experience of
              the seller.
            </>,
          ],
          [
            "Product Specifications",
            <>
              Get the complete processor, RAM, SSD, display, graphics and connectivity specs, it’s all
              there to suit your needs. Cheap refurbished laptops don’t mean you have to give up the
              features you want.
            </>,
          ],
        ]}
      />
      <section id="refurbished-laptop-vs-new-laptop" className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Compare your options">Refurbished Laptop vs New Laptop</Heading>
            <p>
              When it comes time to buy a laptop you want to be sure you get the right one for your needs
              and price range. Refurbished Laptops vs New Laptops both have their own Pros and Cons to
              consider before getting a new device. If you are working, studying or just want something
              reliable to use every day, the key to buying something is to get the laptop that fits your
              budget and what you need.
            </p>
            <Photo name="studio" alt="Two laptops with brushed metal cases" className={s.rounded} />
          </div>
          <div>
            <div className={s.tableBox}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Factor</th>
                    <th scope="col">Refurbished Laptop</th>
                    <th scope="col">New Laptop</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Price</th>
                    <td>Generally more affordable</td>
                    <td>Usually higher</td>
                  </tr>
                  <tr>
                    <th scope="row">Specifications</th>
                    <td>Good specifications at lower prices</td>
                    <td>Latest configurations</td>
                  </tr>
                  <tr>
                    <th scope="row">Model availability</th>
                    <td>Current and previous-generation models</td>
                    <td>Mostly latest models</td>
                  </tr>
                  <tr>
                    <th scope="row">Value</th>
                    <td>Strong value for budget-conscious buyers</td>
                    <td>Higher upfront investment</td>
                  </tr>
                  <tr>
                    <th scope="row">Condition</th>
                    <td>Inspected/tested before sale</td>
                    <td>Brand new</td>
                  </tr>
                  <tr>
                    <th scope="row">Warranty</th>
                    <td>Depends on seller/product</td>
                    <td>Usually manufacturer warranty</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className={c.note}>
              <p>
                If you want to save some money buy refurbished laptops online, it will give you the
                performance you need for less. But if you’re after the latest tech and brand new
                hardware, a new laptop is the way to go. Select based on your requirements specs and
                budget. Check affordable refurbished laptops at Laptopex.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
export function BuyingGuide({ stock }) {
  return (
    <>
      <Reasons />
      <Quality />
      <Commercial />
      <Choosing stock={stock} />
    </>
  );
}
function Benefits() {
  return (
    <>
      <section id="benefits-of-buying-refurbished-laptops-online-from-laptopex" className={s.wrap}>
        <Heading label="Shopping with LaptopEx">
          Benefits of Buying Refurbished Laptops Online from Laptopex
        </Heading>
        <p className={s.intro}>
          More choice, clear information and better value – all in one place. It’s easy access to find
          the refurbished laptop that fits your needs and budget. Laptopex is the best place to buy
          refurbished laptops.
        </p>
        <div className={s.benefits}>
          <div>
            <Icon name="laptop" size={24} />
            <p>
              Large selection of refurbished laptops: Get the best laptop of your choice at our inventory
              for daily use, business, study and work.
            </p>
          </div>
          <div>
            <Icon name="chip" size={24} />
            <p>
              Multiple Brands and Configurations: Choose the processor, RAM, SSD and specifications you
              want as per your need.
            </p>
          </div>
          <div>
            <Icon name="budget" size={24} />
            <p>Budget Friendly: Buy top quality refurbished laptops at the most affordable prices.</p>
          </div>
          <div>
            <Icon name="tune" size={24} />
            <p>
              Full product specs: Laptopex gives you the right product spec information before you buy.
            </p>
          </div>
          <div>
            <Icon name="checkCircle" size={24} />
            <p>
              Quality Inspection / Testing: Major functions and key components of our refurbished laptops
              are inspected and tested by experts before selling.
            </p>
          </div>
          <div>
            <Icon name="shield" size={24} />
            <p>
              <a href="/3-year-warranty/">Warranty</a>, (if any): Check for coverage and warranty terms
              of our refurbished laptops for sale for additional peace of mind.
            </p>
          </div>
          <div>
            <Icon name="truck" size={24} />
            <p>
              <a href="/20-day-return-policy/">Return/Replacement Policy</a>, (If applicable) : Know the
              terms and policy applicable for each laptop before making a purchasing decision.
            </p>
          </div>
          <div>
            <Icon name="bag" size={24} />
            <p>
              Refurbished Laptop Convenience: Find, select and buy your Refurbished Laptop Online from
              your home with Laptopex the best site for refurbished laptops.
            </p>
          </div>
          <div>
            <Icon name="phone" size={24} />
            <p>
              <a href="/all-india-service-center/">Customer Support</a>: Get 24X7 help with questions and
              queries about applicable products and orders through calls and mails.
            </p>
          </div>
        </div>
        <a href="/store/" className={s.primary}>
          Shop Refurbished Laptops Online <Icon name="arrow" />
        </a>
      </section>
      <section id="why-laptopex-is-a-good-place-to-buy-refurbished-laptops" className={s.trust}>
        <div className={s.wrap}>
          <div className={s.split}>
            <div>
              <Heading label="Your purchase">
                Why Laptopex Is a Good Place to Buy Refurbished Laptops
              </Heading>
              <p>
                With certified refurbished laptops, the details behind the device are just as important
                as the discount. Knowing the specs (processor generation and memory, storage, physical
                condition, and battery status) helps you make the right choice. Laptopex is the best
                place to buy refurbished laptops and stocks a vast selection of certified refurbished
                laptops from available brands and configurations.
              </p>
              <p>
                Browse the product info to compare your options instantly. All our products are inspected
                and tested prior to sale and the terms of the{" "}
                <a href="/3-year-warranty/">applicable warranty</a> and{" "}
                <a href="/20-day-return-policy/">return policy</a> can also be reviewed prior to
                purchase. Laptopex is an easy way to browse the best refurbished laptops online and find
                the right product for you.
              </p>
            </div>
            <div>
              <p>
                At <a href="/">Laptopex</a>, you can buy refurbished laptops online across available
                brands, models, and configurations for different needs. Compare processors, RAM, SSD
                storage, condition, pricing, and <a href="/3-year-warranty/">applicable warranty</a> or{" "}
                <a href="/all-india-service-center/">support options</a> before making your choice. Every
                device is inspected and tested for key hardware and functions before sale, so you can
                shop with greater clarity. Find your next laptop at Laptopex, the best site for
                refurbished laptops and choose the configuration that fits the way you work, study, and
                live.
              </p>
              <details>
                <summary>
                  <h3>Compare prices for the same configuration</h3>
                </summary>
                <p>
                  Found the same configuration cheaper somewhere? Tell us — we’d like to know. Compare
                  the processor generation, RAM, SSD, condition and warranty when you check another
                  quote.
                </p>
                <a className={s.link} href="/contact/">
                  Share a quote <Icon name="arrow" size={16} />
                </a>
              </details>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
export function AfterSales({ stock }) {
  return (
    <>
      <Benefits />
      <section id="protection" className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="After-sales support">And If Something Still Goes Wrong</Heading>
            <p>Everything above is what we do before you buy. Here&apos;s what protects you after.</p>
            <div className={c.note}>
              <h3>24x7 Remote Support</h3>
              <p>
                Most software, Windows and driver problems don&apos;t need a service-centre visit at all.
                Our team is available round the clock to take your request and schedule a remote session.
              </p>
              <p>
                <strong>What 24x7 means:</strong> we&apos;re available at any hour to take your request
                and schedule a session &mdash; not that every problem is resolved instantly. Once you
                raise a ticket we contact you within 6 hours and confirm a resolution timeline, usually
                24 to 48 hours depending on the issue.
              </p>
              <p>
                For hardware faults and on-ground service, see{" "}
                <a href="/all-india-service-center/">All Over India Service Center</a>.
              </p>
            </div>
          </div>
          <div className={c.cover}>
            {PROTECTION_BLOCKS.map((block, i) => (
              <a key={block.href} href={block.href}>
                <Icon name={["shield", "bag", "truck", "pin"][i]} size={25} />
                <div>
                  <h3>{block.title}</h3>
                  <p>{block.text}</p>
                </div>
                <Icon name="arrow" size={18} />
              </a>
            ))}
          </div>
        </div>
      </section>
      <Journey
        stepsClass={c.journey}
        shop={stock}
        id="how-to-buy-refurbished-laptops-online-from-laptopex"
        title="How to Buy Refurbished Laptops Online from Laptopex"
        intro={
          <>
            Buying an affordable refurbished laptop online can be simple when you know what to do at each
            stage to get the best suitable device of your choice.
          </>
        }
        cta="Buy Refurbished Laptops Online"
        icons={["search", "laptop", "compare", "shield", "bag", "budget", "truck"]}
        names={[
          "Browse laptops",
          "Choose a model",
          "Compare specs",
          "Check coverage",
          "Add to cart",
          "Complete order",
          "Receive delivery",
        ]}
        steps={[
          <>
            <strong>Step 1: Browse Refurbished Laptops</strong>
            <br />
            Explore the inventory of refurbished laptops online at our site and start sorting options as
            per your budget and usage need.
          </>,
          <>
            <strong>Step 2: Select Your Preferred Brand/Model</strong>
            <br />
            Choose brands and models that match your computing needs, such as work, study, or day-to-day
            use.
          </>,
          <>
            <strong>Step 3: Compare Specifications</strong>
            <br />
            Compare models based on processor, SSD storage, RAM, display, and other key specifications to
            get you required configuration.
          </>,
          <>
            <strong>Step 4: Check Product Condition and Warranty</strong>
            <br />
            Review every listed condition of the laptop along with available warranty, return, or
            replacement terms before confirming.
          </>,
          <>
            <strong>Step 5: Add the Laptop to Your Cart</strong>
            <br />
            Once the right match is found, select the product and add it to your online cart for
            checkout.
          </>,
          <>
            <strong>Step 6: Complete Your Order</strong>
            <br />
            Enter your delivery and <a href="/pay-after-delivery/">payment details</a>, review your
            order, and complete the purchase.
          </>,
          <>
            <strong>Step 7: Receive Your Refurbished Laptop</strong>
            <br />
            Get your selected refurbished laptop{" "}
            <a href="/pay-after-delivery/">delivered to your address</a>, ready for you to start using.
          </>,
        ]}
      />
      <div className={c.corporate}>
        <div className={s.wrap}>
          <Icon name="briefcase" size={30} />
          <p>
            Buying for a team? Corporate accounts get a 7-day free trial, bulk pricing, GST invoicing and
            dedicated support.
          </p>
          <a className={s.primary} href="/corporates/">
            View Corporate Options <Icon name="arrow" size={18} />
          </a>
        </div>
      </div>
    </>
  );
}
export function Closing() {
  return (
    <section id="buy-refurbished-laptops-online-from-laptopex" className={s.wrap}>
      <div className={c.closing}>
        <Heading label="Ready to shop">Buy Refurbished Laptops Online from Laptopex</Heading>
        <p>
          Get the most for your money on your next laptop purchase. Laptopex is the best site for
          refurbished laptops and has a wide range of quality refurbished laptops from different brands
          and configurations to buy online with options for different processor, RAM, SSD storage and
          daily needs. Inexpensive, refurbished laptops that give you the performance and value you’re
          looking for. Compare specs and conditions for a great deal on certified refurbished laptops.
        </p>
        <div className={s.actions}>
          <a href="/store/" className={s.primary}>
            Shop Refurbished Laptops Online <Icon name="arrow" />
          </a>
        </div>
      </div>
    </section>
  );
}
