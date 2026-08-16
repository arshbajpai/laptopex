const FAQS = [
  {
    question: "What is the difference between a refurbished laptop and a second hand laptop?",
    answer:
      "A refurbished laptop is professionally inspected, tested and restored before sale, while a typical second hand laptop is often sold in its existing condition without detailed quality checks or warranty.",
  },
  {
    question: "Where can I buy a reliable refurbished laptop in Bangalore?",
    answer:
      "LaptopEx offers a wide range of refurbished laptops in Bangalore, including Dell, HP, Lenovo, Apple and other leading brands. Order online or on WhatsApp for doorstep delivery, or visit our HSR Layout store if you'd prefer to see them in person.",
  },
  {
    question: "Do you provide delivery across Bangalore?",
    answer:
      "We do. Same-day delivery covers HSR Layout, Koramangala, Indiranagar and BTM Layout. Whitefield, Electronic City, Marathahalli and Jayanagar usually get next-day delivery. For anywhere else in Bangalore, our team can confirm timelines when you enquire.",
  },
  {
    question: "Do you provide same-day delivery for refurbished laptops in Bangalore?",
    answer:
      "In HSR Layout, Koramangala, Indiranagar and BTM Layout — yes, subject to stock. The rest of Bangalore typically gets next-day delivery.",
  },
  {
    question: "Can I check the laptop before making the payment?",
    answer:
      "You can — our Pay After Delivery option lets you inspect the laptop first at eligible locations, and you only pay once you're satisfied.",
  },
  {
    question: "How exactly does Pay After Delivery work?",
    answer:
      "When you place an order, our executive brings the laptop to your home or office. You check it yourself — performance, battery, screen, everything — right there. If you're happy with it, you pay on the spot. If not, you simply return it to our executive and pay nothing. Think of it as an extended, in-person open-box delivery — no advance, no risk.",
  },
  {
    question: "Which refurbished laptop is best for students and professionals in Bangalore?",
    answer:
      "It depends on your usage and budget. We offer Dell, HP, Lenovo and Apple laptops suitable for students, software professionals, designers, freelancers and business users. Our team can help you choose the right configuration.",
  },
  {
    question: "Can I buy refurbished laptops in bulk for my company in Bangalore?",
    answer:
      "We do — LaptopEx supplies bulk refurbished laptops for startups, SMEs, educational institutions and corporate offices across Bangalore, along with GST billing and dedicated business support.",
  },
  // The next two answer the corporate offers the hero pill and the business
  // benefits strip make on this page. They belong here, next to the bulk-order
  // question, so a business buyer reads all three in one place — and so the
  // free-trial promise is qualified in writing rather than only on a pill.
  {
    question: "Who can get the 7-day free trial in Bangalore?",
    answer:
      "The 7-day free trial is for corporate and business buyers only — it is not offered on individual orders. If you are buying for a team, we place the laptops at your Bangalore office for seven days so your own people can put them through real work before you commit to anything. Individual buyers are covered by the free doorstep demo and the 20-day return instead, which do the same job for a single machine.",
  },
  {
    question: "What else do corporate buyers in Bangalore get?",
    answer:
      "Alongside the 7-day trial, corporate accounts get backup laptop support so a failed unit never costs your team a working day, bulk discounts that scale with order volume, and 24×7 remote support. Billing is GST-compliant, delivery can be staggered across your Bangalore locations, and you get a single point of contact for warranty rather than raising a ticket per machine.",
  },
  {
    question: "Do you have a refurbished laptop store in Bangalore?",
    answer:
      "We do — our HSR Layout store is open for walk-ins if you'd like to compare models and get expert advice in person.",
  },
  {
    question: "Do refurbished laptops come with a warranty?",
    answer:
      "Every refurbished laptop from LaptopEx comes with a 3-Year On-Site Warranty, so you're covered well beyond the purchase.",
  },
];

const FAQ_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function BangaloreFaqSection() {
  return (
    <section id="faq" className="bg-[#f3f5f8] px-4 py-10 md:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_SCHEMA) }}
      />
      <div className="mx-auto max-w-[960px]">
        <div className="mb-6 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Got Questions?
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">
            Frequently Asked Questions About Refurbished Laptops in Bangalore
          </h2>
        </div>

        <div className="grid gap-3.5">
          {FAQS.map((item) => (
            <details
              key={item.question}
              className="group overflow-hidden rounded-lg border border-[#d8dde6] bg-white"
            >
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[17px] font-bold text-[#070d25] md:px-7">
                {item.question}
                <span className="flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:hidden">
                  +
                </span>
                <span className="hidden flex-none text-2xl font-normal leading-none text-[#22b34e] group-open:inline">
                  −
                </span>
              </summary>
              <div className="border-t border-[#e5e7eb] px-5 pb-6 pt-4 text-[15px] leading-[1.75] text-[#4b5563] md:px-7">
                {item.answer}
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
