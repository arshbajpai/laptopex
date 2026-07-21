import Image from "next/image";
import FaIcon from "@/components/shared/FaIcon";

const ISO_CERTIFICATE_URL = "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

const USP_ITEMS = [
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
    text: "Buying a second hand laptop in Bangalore is now worry-free. If your laptop doesn't meet your expectations, our 20-Day Return & Replacement Policy lets you exchange or return it with ease.",
  },
  {
    icon: "fa-smile-beam",
    iconBg: "bg-[#f7a400]/10",
    iconColor: "text-[#f7a400]",
    title: "Pay After Delivery",
    text: "Not comfortable paying upfront? With Pay After Delivery, you can inspect and test your laptop before making the payment.",
  },
  {
    icon: "fa-handshake",
    variant: "regular",
    iconBg: "bg-[#f7a400]/10",
    iconColor: "text-[#f7a400]",
    title: "90+ Channel Partners",
    text: "Every refurbished laptop in Bangalore is sourced through our network of 90+ trusted channel partners, ensuring genuine, commercial-grade laptops that meet LaptopEx's quality standards.",
  },
];

export default function BangaloreTrustSection() {
  return (
    <section id="trust" className="bg-slate-50 py-14 md:py-20">
      <div className="mx-auto max-w-[1200px] px-4">
        <div className="mx-auto max-w-[1100px] text-center">
          <h2 className="text-2xl font-bold text-slate-900 md:text-3xl">
            Why Bangalore Trusts LaptopEx
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#ffb300]" />
          <p className="mx-auto mt-4 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]">
            Select your laptop and place your order — online, by phone, or on WhatsApp. Our
            executive delivers it to your doorstep, anywhere in Bangalore. Check it yourself before
            you decide. That&apos;s the LaptopEx promise.
          </p>
          <p className="mx-auto mt-4 max-w-[1180px] text-center text-[15px] leading-[1.65] text-[#4b4b4b]">
            Buying a refurbished laptop shouldn&apos;t mean guessing whether it&apos;ll actually hold
            up. Every laptop that comes through our HSR Layout facility goes through a multi-point
            check — battery health, keyboard response, screen condition, port function — before
            it&apos;s cleared for sale. If something doesn&apos;t pass, it doesn&apos;t go out.
          </p>
          <p className="mx-auto mt-3 max-w-[1100px] text-center text-[16px] leading-[1.75] text-[#4b4b4b]">
            That&apos;s the standard behind every second hand laptop in Bangalore we sell, from
            Koramangala and Indiranagar to BTM Layout and Whitefield.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-stretch">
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
