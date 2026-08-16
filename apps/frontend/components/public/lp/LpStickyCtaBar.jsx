"use client";

import { useEffect, useState } from "react";
import FaIcon from "@/components/shared/FaIcon";

// Mobile-only sticky bottom CTA bar (WhatsApp + Call).
//
// Two integration hooks with the global layout:
//  - data-laptopex-mobile-sticky-blocker="1": FloatingLeadActions.jsx observes this
//    and auto-hides the global mobile Enquiry bar while this LP bar is on screen, so
//    there is never a double bar.
//  - data-laptopex-whatsapp-link="1": WhatsAppLeadClient.jsx rewrites this anchor's
//    href to embed the visitor RFID (and swap the assigned number) at runtime.
//
// Client component only because of the reveal rule below. It renders no state on
// the server beyond the hidden starting position.

// The hero sets this id (NcrCityLandingTemplate). While any part of it is on
// screen the bar stays hidden: on a phone the hero's own WhatsApp and Call
// buttons sit low enough that a bottom bar lands directly on top of them.
const HERO_SELECTOR = "#lp-hero";

export default function LpStickyCtaBar({ whatsappHref, phoneTelHref, phoneDisplay }) {
  // Starts hidden so there is no flash of the bar over the hero on first paint.
  // If no hero element is found the effect reveals it immediately, which is the
  // old always-on behaviour — a page without a #lp-hero must not lose its CTAs.
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const hero = document.querySelector(HERO_SELECTOR);
    if (!hero) {
      setRevealed(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => setRevealed(!entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  return (
    // Hidden with opacity + pointer-events, NEVER with translate-y-full.
    // FloatingLeadActions decides whether to show the global mobile Enquiry bar
    // by testing whether this element's rect is inside the viewport. Translating
    // it off screen would make that check fail and pop the global bar up over the
    // hero instead — the exact overlap this reveal rule exists to remove. Staying
    // put and merely invisible keeps the global bar suppressed the whole way down.
    <div
      data-laptopex-mobile-sticky-blocker="1"
      aria-hidden={!revealed}
      className={`fixed inset-x-0 bottom-0 z-[95] grid grid-cols-2 border-t border-slate-800 shadow-[0_-6px_20px_rgba(0,0,0,0.18)] transition-opacity duration-300 md:hidden ${
        revealed ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <a
        href={whatsappHref}
        data-laptopex-whatsapp-link="1"
        target="_blank"
        rel="noopener"
        tabIndex={revealed ? undefined : -1}
        className="inline-flex h-14 items-center justify-center gap-2 bg-[#19d466] text-white"
        aria-label="Chat with LaptopEx on WhatsApp"
      >
        <FaIcon iconClassName="fa-brands fa-whatsapp" className="text-xl" aria-hidden="true" />
        <span className="text-[16px] font-bold">WhatsApp</span>
      </a>
      <a
        href={phoneTelHref}
        tabIndex={revealed ? undefined : -1}
        className="inline-flex h-14 items-center justify-center gap-2 bg-[#ff8a00] text-white"
        aria-label={`Call LaptopEx at ${phoneDisplay}`}
      >
        <FaIcon iconClassName="fa-solid fa-phone" className="text-lg" aria-hidden="true" />
        <span className="text-[16px] font-bold">Call Now</span>
      </a>
    </div>
  );
}
