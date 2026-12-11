import s from "./guide.module.css";
const paths = {
  arrow: "M4 12h16m-6-6 6 6-6 6",
  back: "M20 12H4m6-6-6 6 6 6",
  top: "M12 20V4m-6 6 6-6 6 6",
  down: "m6 9 6 6 6-6",
  close: "M6 6l12 12M6 18 18 6",
  bag: "M4 7h16l1 14H3L4 7ZM9 10V6a3 3 0 0 1 6 0v4",
  brand: "M3 4h9l10 10-8 8L3 11V4ZM8 8h.1",
  budget: "M20 9V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15v12H5a2 2 0 0 1-2-2V6m18 6h-5a2 2 0 0 0 0 4h5z",
  chip: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3",
  briefcase: "M3 7h18v13H3zM8 7V4h8v3M3 11l9 3 9-3m-9 1v4",
  compare: "M12 3v18M3 5h6v14H3zM15 5h6v14h-6z",
  store:
    "M4 10v11h16V10M2 10l2-7h16l2 7a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 10ZM9 21v-6h6v6",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  shield: "m12 2 8 3v6q0 7-8 11-8-4-8-11V5l8-3ZM8.5 11.5 11 14l5-5",
  check: "m5 12 4 4L19 6",
  checkCircle: "M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM7.5 12l3 3 6-6",
  truck:
    "M2 17h2M2 5h12v12H8M14 9h4l4 5v3h-2m-6 0h2M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  heart: "M12 21 3.8 13A6 6 0 0 1 12 4.4 6 6 0 0 1 20.2 13Z",
  laptop: "M4 5h16v12H4zM2 19h20",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5",
  tune: "M4 7h8m4 0h4M4 17h3m4 0h9M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  spark: "m10 3 2.5 7L20 13l-7.5 2.5L10 22l-2.5-6.5L1 13l6.5-3L10 3ZM19 2v6m-3-3h6",
  phone: "m6 3 3 5-2 3q2 4 6 6l3-2 5 3-2 4Q4 20 2 5Z",
};
export function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Photo({ name, alt, className }) {
  const path = "/lp/preowned/" + name;
  return (
    <img
      width="1080"
      height="720"
      loading="lazy"
      decoding="async"
      className={className}
      alt={alt}
      sizes="(max-width:700px) 95vw, 600px"
      srcSet={path + "-sm.webp 540w, " + path + ".webp 1080w"}
      src={path + ".webp"}
    />
  );
}
export function Heading({ label, children }) {
  return (
    <div className={s.heading}>
      <div className={s.eyebrow}>{label}</div>
      <h2>{children}</h2>
    </div>
  );
}
export const ids = {
  needs: "best-2nd-hand-laptop-for-different-requirements",
  brands: "popular-brands-for-2nd-hand-laptops",
  trust: "why-buy-a-2nd-hand-laptop-from-laptopex",
  confidence: "buy-2nd-hand-laptop-online-with-confidence",
  guide: "how-to-choose-the-best-2nd-hand-laptop",
  versus: "2nd-hand-laptop-vs-new-laptop",
  investment: "why-a-2nd-hand-laptop-can-be-a-smart-investment",
  steps: "how-to-buy-a-2nd-hand-laptop-online-from-laptopex",
  faqs: "frequently-asked-questions-about-2nd-hand-laptops",
};
export function track(event, details = {}) {
  if (typeof window !== "undefined")
    (window.dataLayer ||= []).push({
      event,
      page_type: /^\/why-buy-refurbished-laptop\/?$/.test(window.location.pathname)
        ? "refurbished_laptop"
        : "second_hand_laptop",
      ...details,
    });
}
