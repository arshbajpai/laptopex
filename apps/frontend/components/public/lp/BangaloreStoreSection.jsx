import FaIcon from "@/components/shared/FaIcon";
import BangaloreDeliveryZones from "@/components/public/lp/BangaloreDeliveryZones";

export default function BangaloreStoreSection() {
  return (
    <section id="visit-delivery" className="scroll-mt-24 bg-white px-4 py-10 md:py-12">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto mb-6 max-w-[890px] text-center">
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
                  Basement, First Office, 78, 14th Main Rd,
                  <br />
                  Sector 6, HSR Layout, Bengaluru, Karnataka 560102
                </span>
              </div>
              <div className="grid grid-cols-[22px_1fr] items-start gap-3.5 text-[15px] leading-[1.55] text-[#4b5563]">
                <FaIcon iconClassName="fa-solid fa-phone" className="mt-0.5 text-[#2dbb4f]" aria-hidden="true" />
                <a href="tel:+917303134098">+91 73031 34098</a>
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
            {/* CID 14658254179882372264 = 0xcb6c94838b460ca8 — same listing the
                sitewide footer and the ElectronicsStore sameAs point at. */}
            <a
              href="https://www.google.com/maps?cid=14658254179882372264"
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
                Basement, First Office, 78, 14th Main Rd, Sector 6, HSR Layout, Bengaluru,
                Karnataka 560102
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

        <BangaloreDeliveryZones />
      </div>
    </section>
  );
}
