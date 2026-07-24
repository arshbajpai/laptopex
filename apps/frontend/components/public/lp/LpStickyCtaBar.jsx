import FaIcon from "@/components/shared/FaIcon";

// Mobile-only sticky bottom CTA bar (WhatsApp + Call). Server component — no client
// state needed.
//
// Two integration hooks with the global layout:
//  - data-laptopex-mobile-sticky-blocker="1": FloatingLeadActions.jsx observes this
//    and auto-hides the global mobile Enquiry bar while this LP bar is on screen, so
//    there is never a double bar.
//  - data-laptopex-whatsapp-link="1": WhatsAppLeadClient.jsx rewrites this anchor's
//    href to embed the visitor RFID (and swap the assigned number) at runtime.
export default function LpStickyCtaBar({ whatsappHref, phoneTelHref, phoneDisplay }) {
  return (
    <div
      data-laptopex-mobile-sticky-blocker="1"
      className="fixed inset-x-0 bottom-0 z-[95] grid grid-cols-2 border-t border-slate-800 shadow-[0_-6px_20px_rgba(0,0,0,0.18)] md:hidden"
    >
      <a
        href={whatsappHref}
        data-laptopex-whatsapp-link="1"
        target="_blank"
        rel="noopener"
        className="inline-flex h-14 items-center justify-center gap-2 bg-[#19d466] text-white"
        aria-label="Chat with LaptopEx on WhatsApp"
      >
        <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-xl" aria-hidden="true" />
        <span className="text-[16px] font-bold">WhatsApp</span>
      </a>
      <a
        href={phoneTelHref}
        className="inline-flex h-14 items-center justify-center gap-2 bg-[#ff8a00] text-white"
        aria-label={`Call LaptopEx at ${phoneDisplay}`}
      >
        <FaIcon iconClassName="fa-solid fa-phone" className="text-lg" aria-hidden="true" />
        <span className="text-[16px] font-bold">Call Now</span>
      </a>
    </div>
  );
}
