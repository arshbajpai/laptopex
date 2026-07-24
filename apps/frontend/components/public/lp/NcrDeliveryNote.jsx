import FaIcon from "@/components/shared/FaIcon";

// Doorstep-first delivery block for NCR cities WITHOUT a physical office
// (Delhi, Ghaziabad, Faridabad, and the neutral Delhi-NCR hub).
//
// Deliberately NO per-area delivery timings — NCR timings are unverified, so we
// never fabricate them (unlike the Bangalore delivery-zone table). Coverage is
// framed softly and confirmed on WhatsApp per the brief.
export default function NcrDeliveryNote({ store, localAreas = [], cityName }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <article className="rounded-2xl border border-slate-200 bg-slate-50 p-6 md:p-8">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-[#ff8a00]/10 text-[#ff8a00]">
            <FaIcon iconClassName="fa-solid fa-truck-fast" className="text-lg" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[15px] leading-[1.7] text-slate-700">{store.intro}</p>
            {store.nearestOfficeLine ? (
              <p className="mt-3 text-[14px] leading-[1.65] text-slate-500">
                {store.nearestOfficeLine}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-[#ff8a00]/25 bg-[#ff8a00]/[0.06] px-4 py-3.5 text-[14px] font-semibold text-[#8a4b00]">
          {store.coverageLine}
        </div>

        <a
          href={store.whatsappCheckHref}
          data-laptopex-whatsapp-link="1"
          target="_blank"
          rel="noopener"
          className="mt-5 inline-flex h-12 items-center justify-center gap-2.5 rounded-lg bg-[#19d466] px-6 text-[15px] font-bold text-white transition hover:brightness-105"
        >
          <FaIcon iconClassName="fa-brands fa-whatsapp" aria-hidden="true" />
          {store.whatsappCheckLabel}
        </a>
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
        <h3 className="text-base font-extrabold text-slate-900">
          Areas we deliver to in {cityName}
        </h3>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {localAreas.map((area) => (
            <span
              key={area}
              className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-semibold text-slate-700"
            >
              {area}
            </span>
          ))}
        </div>
        <p className="mt-5 text-[13px] italic leading-[1.65] text-slate-400">
          Delivery timing depends on model availability and your exact address. Confirm the
          timing for your locality with our team when you order.
        </p>
      </article>
    </div>
  );
}
