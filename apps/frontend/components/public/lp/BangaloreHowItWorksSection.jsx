import Image from "next/image";

const STEPS = [
  {
    number: 1,
    icon: "/lp/second-hand-laptop-bangalore/icon-choose-laptop-v2.webp",
    title: "Choose Your Laptop",
    text: "Browse Dell, HP and Lenovo models online, or walk into our HSR Layout store to see them in person.",
  },
  {
    number: 2,
    icon: "/lp/second-hand-laptop-bangalore/icon-home-trial-v2.webp",
    title: "Free Trial At Home/Office",
    text: "Take it home or to your office and put it through your actual workday for a few days before deciding.",
  },
  {
    number: 3,
    icon: "/lp/second-hand-laptop-bangalore/icon-pay-satisfaction-v2.webp",
    title: "Pay After Satisfaction",
    text: "Only pay once you're happy with it — no advance, no pressure.",
  },
  {
    number: 4,
    icon: "/lp/second-hand-laptop-bangalore/icon-return-box-v2.webp",
    title: "Not Satisfied?",
    text: "Return it within 20 days, no questions asked, and we'll sort out a replacement or refund.",
  },
];

export default function BangaloreHowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-white px-4 py-14 md:py-20">
      <div className="mx-auto max-w-[1240px] rounded-[28px] border border-[#d4a129]/35 bg-gradient-to-br from-[#061221] to-[#0d2440] p-6 shadow-[0_24px_60px_rgba(6,12,22,0.35)] md:p-12">
        <div className="mb-10 text-center">
          <div className="flex items-center justify-center gap-4">
            <span className="hidden h-px flex-1 max-w-[120px] bg-gradient-to-r from-transparent to-[#d4a129]/70 sm:block" />
            <span className="text-lg text-[#d4a129]">&#10022;</span>
            <h2 className="text-2xl font-extrabold text-white md:text-4xl">How It Works</h2>
            <span className="text-lg text-[#d4a129]">&#10022;</span>
            <span className="hidden h-px flex-1 max-w-[120px] bg-gradient-to-l from-transparent to-[#d4a129]/70 sm:block" />
          </div>
          <p className="mt-2.5 text-sm text-white/55">Simple. Transparent. Hassle-Free.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <article
              key={step.title}
              className="relative rounded-2xl border border-[#d4a129]/30 bg-white/[0.025] p-6 pb-7 text-center shadow-[inset_0_0_24px_rgba(255,255,255,0.015)]"
            >
              {index < STEPS.length - 1 ? (
                <span className="pointer-events-none absolute right-[-18px] top-12 hidden text-sm text-white/90 [text-shadow:0_0_12px_rgba(255,255,255,0.45)] lg:block">
                  &#183;&#183;&#183;&#9654;
                </span>
              ) : null}

              <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-[#d4a129] text-[17px] font-bold text-[#061221]">
                {step.number}
              </div>
              <div className="relative mx-auto mb-4 h-24 w-28">
                <Image
                  src={step.icon}
                  alt={step.title}
                  fill
                  sizes="112px"
                  loading="lazy"
                  className="object-contain drop-shadow-[0_12px_14px_rgba(0,0,0,0.28)]"
                />
              </div>
              <h3 className="mb-2 text-base font-bold leading-snug text-white">{step.title}</h3>
              <p className="text-[13px] leading-[1.6] text-white/60">{step.text}</p>
            </article>
          ))}
        </div>

        <div className="mt-8 grid gap-6 rounded-2xl border border-[#d4a129]/25 bg-[#d4a129]/[0.04] p-6 sm:grid-cols-[1fr_1px_1fr] sm:items-center md:p-8">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative h-[92px] w-[92px] flex-none drop-shadow-[0_16px_18px_rgba(0,0,0,0.42)] md:h-[100px] md:w-[100px]">
              <Image
                src="/lp/second-hand-laptop-bangalore/icon-warranty-badge.webp"
                alt="3 year on-site warranty badge"
                fill
                sizes="100px"
                loading="lazy"
                className="object-contain"
              />
            </div>
            <div>
              <h3 className="whitespace-nowrap text-xl font-extrabold text-white md:text-2xl">
                <span className="text-[#f1b72f]">3-Year</span> On-Site Warranty
              </h3>
              <p className="mt-1.5 text-sm text-white/58">Service at your doorstep, not just in our store.</p>
            </div>
          </div>

          <span className="hidden h-[106px] w-px bg-gradient-to-b from-transparent via-[#d4a129]/80 to-transparent sm:block" aria-hidden="true" />

          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="relative h-[92px] w-[126px] flex-none overflow-hidden rounded-lg drop-shadow-[0_16px_18px_rgba(0,0,0,0.34)] md:h-[104px] md:w-[140px]">
              <Image
                src="/lp/second-hand-laptop-bangalore/icon-india-map.webp"
                alt="All over India service center coverage"
                fill
                sizes="140px"
                loading="lazy"
                className="scale-[1.8] object-contain object-center"
              />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-white md:text-2xl">
                <span className="text-[#f1b72f]">All Over India</span> Service Center
              </h3>
              <p className="mt-1.5 text-sm text-white/58">Wherever you are, our support network isn&apos;t far.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
