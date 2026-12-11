import styles from "./DelhiGuide.module.css";

const sections = {
  uses: "Used laptops in Delhi for different needs",
  price: "What determines the price of a second hand laptop in Delhi?",
  choose: "How to choose a second hand laptop",
  shop: "Buying from a laptop shop or ordering online in Delhi",
  refurbished: "Refurbished vs second hand laptops",
  order: "How to buy a second hand laptop in Delhi from LaptopEx",
  "delhi-faq": "Frequently asked questions",
};

const useCases = [
  {
    title: "Office work",
    image: "/lp/preowned/office-sm.webp",
    text: "For email, MS Office, accounting and video meetings, start with 8 GB RAM and an SSD. If you work from home, check the webcam, microphone and the port you need for your monitor.",
  },
  {
    title: "Students",
    image: "/lp/preowned/student-sm.webp",
    text: "For classes, assignments and presentations, balance battery health and carrying weight against screen size. For coding, check the requirements of your course tools. Running an emulator or a virtual machine can make extra RAM more useful than a larger display.",
  },
  {
    title: "Business professionals",
    image: "/lp/preowned/business-sm.webp",
    text: "For larger spreadsheets, video calls and multiple applications open together, compare 16 GB models. Ask about docking support and whether the laptop charges through USB-C if you share desks or travel between offices.",
  },
  {
    title: "Everyday use on a budget",
    image: "/lp/preowned/everyday-sm.webp",
    text: "For documents, streaming, browsing and email, an SSD and a clear screen can matter more than a higher processor badge. Try the speakers and keyboard, and leave room in your budget for any accessory you still need.",
  },
];

const comparisons = [
  ["Previous ownership", "Previously owned", "Previously owned or returned"],
  ["Testing", "Ask which functions the seller checked.", "Ask what was inspected, tested or repaired before resale."],
  ["Condition", "Assess wear on the actual unit.", "Check the condition grade and any remaining cosmetic wear."],
  ["Warranty", "Depends on the seller and product.", "Depends on the seller, product and written terms."],
  ["Price", "Reflects the configuration and condition.", "Can also reflect preparation, repairs and included support."],
];

function ContentsLinks() {
  return (
    <ul className={styles.links}>
      <li><a href="#delhi-stock">Explore second hand laptops in Delhi</a></li>
      {Object.entries(sections).map(([id, title]) => (
        <li key={id}><a href={`#${id}`}>{title}</a></li>
      ))}
    </ul>
  );
}

function GuideContents() {
  return (
    <nav className={styles.contents} aria-label="On this page">
      <div className={styles.desktopContents}>
        <strong>On this page</strong>
        <ContentsLinks />
      </div>
      <details className={styles.mobileContents}>
        <summary>On this page</summary>
        <ContentsLinks />
      </details>
    </nav>
  );
}

function Section({ id, children }) {
  return (
    <section id={id} className={styles.section}>
      <h2>{sections[id]}</h2>
      {children}
    </section>
  );
}

function ComparisonTable() {
  return (
    <div className={styles.comparison}>
      <table role="table">
        <caption className="sr-only">Used and refurbished laptop buying comparison</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Factor</th>
            <th role="columnheader" scope="col">Used / second hand</th>
            <th role="columnheader" scope="col">Refurbished</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {comparisons.map(([factor, used, refurbished]) => (
            <tr key={factor} role="row">
              <th scope="row" role="rowheader">{factor}</th>
              <td role="cell">{used}</td>
              <td role="cell">{refurbished}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DelhiBuyingGuide({ faq = [] }) {
  return (
    <article className={styles.guide}>
      <div className={styles.layout}>
        <GuideContents />
        <div className={styles.body}>
          <Section id="uses">
            <div className={styles.useCases}>
              {useCases.map(({ title, image, text }) => (
                <div key={title}>
                  <img src={image} alt="" width="540" height="360" loading="lazy" decoding="async" />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="price">
            <p>
              Start with the price of the configuration you would actually order. A listing may offer
              both 8 GB and 16 GB of RAM, or more than one SSD size. Two machines sold as “Core i5”
              can also be several processor generations apart. The model, display resolution, physical
              condition and written warranty all affect how much you get for your money.
            </p>
            <div className={styles.tip}>
              <h3>How to get more value from your budget</h3>
              <p>
                Shortlist two listings and write down the full processor name, RAM, SSD size, display
                and warranty for each. If one costs more, identify the difference you would use. For
                example, a 512 GB SSD may be worth paying for if you keep project files locally, while a
                lighter 256 GB model may be a better fit for classes and cloud documents.{" "}
                <a href="#delhi-stock">Compare currently listed laptops and prices</a>.
              </p>
            </div>
          </Section>

          <Section id="choose">
            <h3>Choose the right processor</h3>
            <p>
              Check the complete Intel Core or AMD Ryzen model and generation against your
              applications’ requirements. An i7 badge alone tells you little about how an older laptop
              will handle your workload.
            </p>
            <h3>Check RAM and storage</h3>
            <p>
              Use 8 GB as a starting point for everyday office work. Consider 16 GB for heavier
              multitasking. Check whether the memory is soldered or upgradeable, how much SSD space
              you need and whether the quoted price includes that configuration.
            </p>
            <h3>Inspect the laptop and battery</h3>
            <p>
              Open and close the lid, type on every key, try the touchpad and connect a USB device.
              Look for pressure marks on a light screen and check for flicker. Ask to see battery
              health, then briefly unplug the charger to check that the laptop stays on.
            </p>
            <h3>Read the warranty and return terms</h3>
            <p>
              Check what is covered, which accessories or components have exclusions, where service is
              available and how to report a problem. Read the <a href="/3-year-warranty/">on-site
              warranty</a> and <a href="/20-day-return-policy/">20-day return and replacement
              policy</a> before checkout.
            </p>
          </Section>

          <Section id="shop">
            <h3>Checking a laptop in person</h3>
            <p>
              At a second hand laptop shop, ask to inspect the exact unit on the invoice. Try its
              keyboard and screen, compare two configurations side by side and ask for the warranty in
              writing. If you want to visit LaptopEx, <a href="/contact/">check the listed NCR
              locations and contact details</a>. Confirm stock and visiting arrangements before
              travelling to the Sector 3 office in Noida.
            </p>
            <h3>Buying a used laptop online in Delhi</h3>
            <p>
              Open the individual product listing, select the RAM and SSD you need, and check the
              total payable amount. Ask for condition details, battery information and the supplied
              charger. Confirm delivery options for your PIN code. LaptopEx offers{" "}
              <a href="/pay-after-delivery/">pay after delivery in eligible areas</a> of Delhi NCR.
            </p>
            <h3>What to ask a second hand laptop dealer</h3>
            <ul>
              <li>Will the invoice identify the model and purchased configuration?</li>
              <li>What was tested, and are there repairs or cosmetic marks I should know about?</li>
              <li>What is the final price, including delivery or optional upgrades?</li>
              <li>Who handles a return or repair, and how do I contact them after delivery?</li>
            </ul>
          </Section>

          <Section id="refurbished">
            <p>
              A used laptop has had a previous owner. A refurbished laptop has also been prepared for
              resale. The useful distinction is what was done to the particular machine and what the
              seller will support afterwards.
            </p>
            <ComparisonTable />
            <h3>Why choose a quality-tested business laptop?</h3>
            <p>
              A checked, pre-owned Latitude, EliteBook or ThinkPad can put a business keyboard,
              docking options or extra memory within your budget. Ask which checks were performed on
              the unit and compare its price with a new laptop that meets the same requirements.
              LaptopEx lists a nationwide <a href="/all-india-service-center/">service partner
              network</a> for after-sales enquiries.
            </p>
            <p><a href="/store/">Shop refurbished laptops</a></p>
          </Section>

          <Section id="order">
            <ol className={styles.steps}>
              <li>Browse the available laptops and shortlist models within budget.</li>
              <li>Pick your preferred brand, display size and model.</li>
              <li>Compare the exact processor, RAM and SSD for the variants you selected.</li>
              <li>Review condition, price, warranty and the return procedure.</li>
              <li>
                Order online or <a href="#enquire">request a callback about a doorstep
                demonstration</a>. Confirm availability for your address.
              </li>
              <li>
                Check the delivered unit against your order and complete payment using the option you
                selected. Keep the invoice for service requests.
              </li>
            </ol>
            <p><a href="#delhi-stock">Buy a second hand laptop in Delhi</a></p>
          </Section>

          <Section id="delhi-faq">
            <div className={styles.faq}>
              {faq.map(({ question, answer }) => (
                <details key={question}>
                  <summary><h3>{question}</h3></summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </article>
  );
}
