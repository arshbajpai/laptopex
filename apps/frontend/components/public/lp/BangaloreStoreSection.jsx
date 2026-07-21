import FaIcon from "@/components/shared/FaIcon";

const SAME_DAY_AREAS = ["HSR Layout", "Koramangala", "Indiranagar", "BTM Layout"];
const NEXT_DAY_AREAS = ["Whitefield", "Electronic City", "Marathahalli", "Jayanagar"];

export default function BangaloreStoreSection() {
  return (
    <section id="visit-delivery" className="scroll-mt-24 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto mb-8 max-w-[890px] text-center">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Walk-In Store
          </p>
          <h2 className="text-2xl font-bold text-[#111827] md:text-[30px]">
            Visit Our Bangalore Store
          </h2>
          <p className="mx-auto mt-4 max-w-[780px] text-base leading-[1.65] text-[#4b5563]">
            Order online or on WhatsApp and we&apos;ll deliver across Bangalore — check the laptop
            with our executive before you pay. Prefer to see it in person first? Our HSR Layout
            store is open for walk-ins too.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)]">
          <article className="flex flex-col justify-center rounded-lg bg-[#f4f5f7] p-7">
            <h2 className="text-lg font-extrabold text-[#111827]">LaptopEx — HSR Layout</h2>
            <div className="mt-5 grid gap-4">
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-location-dot" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <span>
                  6th Sector, HSR Layout,
                  <br />
                  Bengaluru, Karnataka 560102
                </span>
              </div>
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-phone" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <a href="tel:+919742758883">+91 97427 58883</a>
              </div>
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-clock" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <span>Mon&ndash;Sat: 10:00 AM &ndash; 7:00 PM</span>
              </div>
            </div>
            <a
              href="https://wa.me/919742758883?text=Hi%20LaptopEx%2C%20please%20share%20directions%20to%20your%20HSR%20Layout%20office."
              target="_blank"
              rel="noopener"
              className="mt-7 inline-flex h-[50px] items-center justify-center gap-2.5 rounded bg-[#2dbb4f] text-[16px] font-bold text-white transition hover:bg-[#229b40]"
            >
              <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
              WhatsApp for Directions
            </a>
          </article>

          <div className="relative h-[280px] overflow-hidden rounded-lg border border-[#d9e2ef] bg-[#eef5ff] sm:h-[390px]">
            <a
              href="https://share.google/TKQpvmDDMii2HYWMs"
              target="_blank"
              rel="noopener"
              className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded bg-white px-3 py-2 text-[14px] font-extrabold text-[#2563eb] shadow-[0_6px_18px_rgba(17,24,39,0.12)]"
            >
              Open in Maps
              <FaIcon iconClassName="fa-solid fa-arrow-up-right-from-square" className="text-[12px]" aria-hidden="true" />
            </a>
            <div className="absolute inset-x-3 bottom-3 z-10 rounded-md bg-white/95 px-3 py-2.5 text-[13px] font-extrabold leading-[1.45] text-[#111827] shadow-[0_8px_22px_rgba(17,24,39,0.14)]">
              LaptopEx — HSR Layout{" "}
              <span className="block font-medium text-[#4b5563]">
                L63, 15th Cross Road, 6th Sector, Bengaluru 560102
              </span>
            </div>
            <iframe
              title="LaptopEx Bangalore office map"
              loading="eager"
              referrerPolicy="no-referrer-when-downgrade"
              src="https://www.google.com/maps?q=LaptopEx-%20Bangalore%20Head%20Office&output=embed"
              className="h-full w-full border-0"
            />
          </div>
        </div>

        <article className="mt-5 rounded-lg border border-[#d9e2ef] bg-white p-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-[25px] items-center rounded-[3px] bg-[#22b34e] px-3.5 text-[11px] font-extrabold uppercase tracking-wide text-white">
              Same Day
            </span>
            <h3 className="text-base font-extrabold text-[#111827]">Delivery Across Bangalore</h3>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {SAME_DAY_AREAS.map((area) => (
              <span
                key={area}
                className="inline-flex h-8 items-center rounded-full border border-[#bbdec9] bg-[#eefaf2] px-3.5 text-sm font-bold text-[#12843a]"
              >
                {area}
              </span>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex h-[25px] items-center rounded-[3px] bg-[#111427] px-3.5 text-[11px] font-extrabold uppercase tracking-wide text-white">
              Next Day
            </span>
            <h3 className="text-base font-extrabold text-[#111827]">Delivery Available Nearby</h3>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            {NEXT_DAY_AREAS.map((area) => (
              <span
                key={area}
                className="inline-flex h-8 items-center rounded-full border border-[#d7dee9] bg-[#f5f7fb] px-3.5 text-sm font-bold text-[#4b5563]"
              >
                {area}
              </span>
            ))}
          </div>
          <p className="mt-3.5 text-[13px] italic text-[#8b95a5]">
            Delivery timing depends on model availability and address confirmation.
          </p>
        </article>
      </div>
    </section>
  );
}
