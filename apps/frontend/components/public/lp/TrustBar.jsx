import Image from "next/image";
import FaIcon from "@/components/shared/FaIcon";

const ISO_CERTIFICATE_URL = "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

// Heading differs by variant. "city" keeps the deliberate Bangalore-local SEO
// wording; "global" is city-neutral for the national USP / hub pages.
const HEADINGS = {
  city: "Why Bangalore Trusts LaptopEx",
  global: "Why Trust LaptopEx",
};

const SUBHEAD = "Premium Refurbished Laptops. Trusted Warranty. Pay After Delivery.";

// Cards 2, 3 and 4 change between variants; card 1 is identical.
const CARD_TEXT = {
  return: {
    city: "Buying a second hand laptop in Bangalore is now worry-free. If your laptop doesn't meet your expectations, our 20-Day Return & Replacement Policy lets you exchange or return it with ease.",
    global:
      "Buying a refurbished laptop is now worry-free. If your laptop doesn't meet your expectations, our 20-Day Return & Replacement Policy lets you exchange or return it with ease.",
  },
  // Pay After Delivery is only available in Delhi NCR and Bangalore. The city
  // variant is accurate as-is; the global variant (shown on national pages)
  // must carry the location qualifier so it doesn't imply nationwide coverage.
  payment: {
    city: "Not comfortable paying upfront? With Pay After Delivery, you can inspect and test your laptop before making the payment.",
    global:
      "Not comfortable paying upfront? With Pay After Delivery, available in Delhi NCR and Bangalore, you can inspect and test your laptop before making the payment.",
  },
  service: {
    city: "Bought your refurbished laptop in Bangalore but moved to another city? Our network of 90+ service partners across India means reliable support is never far away, wherever you go.",
    global:
      "Moved to a new city after buying your refurbished laptop? Our network of 90+ service partners across India means reliable support is never far away, wherever you go.",
  },
};

function buildUspItems(variant) {
  return [
    {
      icon: "fa-award",
      iconBg: "bg-[#f7a400]/10",
      iconColor: "text-[#f7a400]",
      title: "3-Year On-Site Warranty",
      text: "Every refurbished laptop comes with a comprehensive 3-Year On-Site Warranty, giving you reliable after-sales support and complete peace of mind long after your purchase.",
    },
    {
      icon: "fa-retweet",
      iconBg: "bg-[#f7a400]/10",
      iconColor: "text-[#f7a400]",
      title: "20-Day Return & Replacement",
      text: CARD_TEXT.return[variant],
    },
    {
      icon: "fa-smile-beam",
      iconBg: "bg-[#f7a400]/10",
      iconColor: "text-[#f7a400]",
      title: "Pay After Delivery",
      text: CARD_TEXT.payment[variant],
    },
    {
      icon: "fa-location-dot",
      iconBg: "bg-[#f7a400]/10",
      iconColor: "text-[#f7a400]",
      title: "All Over India Service Center",
      text: CARD_TEXT.service[variant],
    },
  ];
}

export default function TrustBar({ variant = "city" }) {
  const heading = HEADINGS[variant] ?? HEADINGS.city;
  const USP_ITEMS = buildUspItems(HEADINGS[variant] ? variant : "city");

  return (
    <section id="trust" className="bg-slate-50 py-10 md:py-14">
      <div className="mx-auto max-w-[1200px] px-4">
        <div className="mx-auto max-w-[1100px] text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">{heading}</h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
          <p className="mx-auto mt-4 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]">
            {SUBHEAD}
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.1fr_0.9fr] lg:items-stretch">
          <div className="grid gap-4 sm:grid-cols-2">
            {USP_ITEMS.map((item) => (
              <article
                key={item.title}
                className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 text-center shadow-sm"
              >
                <span
                  className={`flex h-[54px] w-[54px] items-center justify-center rounded-2xl ${item.iconBg}`}
                >
                  <FaIcon
                    iconClassName={`${item.variant === "regular" ? "fa-regular" : "fa-solid"} ${item.icon}`}
                    className={`text-xl ${item.iconColor}`}
                    aria-hidden="true"
                  />
                </span>
                <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-[1.55] text-slate-500">{item.text}</p>
              </article>
            ))}
          </div>

          <a
            href={ISO_CERTIFICATE_URL}
            className="relative block min-h-[280px] overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#061221] to-[#0d2440] p-3 shadow-[0_18px_44px_rgba(15,23,42,0.18)]"
            aria-label="View LaptopEx ISO 9001:2015 certificate"
          >
            <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-xl">
              <Image
                src="/lp/second-hand-laptop-bangalore/iso-certified-badge.webp"
                alt="LaptopEx ISO 9001:2015 certified quality assurance badge"
                fill
                loading="lazy"
                sizes="(max-width: 1024px) 90vw, 500px"
                className="object-cover object-center"
              />
            </div>
            <p className="mt-3 text-center text-sm font-bold text-emerald-300">
              ISO 9001:2015 Certified Company — Quality Assured, Trust Delivered.
            </p>
          </a>
        </div>
      </div>
    </section>
  );
}
