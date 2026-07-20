import FaIcon from "@/components/shared/FaIcon";

const CHECKLIST_ITEMS = [
  {
    icon: "fa-chart-line",
    title: "Performance",
    text: "Open a few apps together and check if everything runs smoothly.",
  },
  {
    icon: "fa-battery-half",
    title: "Battery",
    text: "Ask for the battery health percentage, not just “it's working.”",
  },
  {
    icon: "fa-display",
    title: "Screen & Keyboard",
    text: "Check for dead pixels and test every key.",
  },
  {
    icon: "fa-plug",
    title: "Ports",
    text: "Test the USB ports, charging port and audio jack.",
  },
  {
    icon: "fa-shield-halved",
    title: "Warranty",
    text: "Always get the warranty details in writing.",
  },
];

export default function BangaloreBuyerChecklistSection() {
  return (
    <section id="buyer-checklist" className="bg-gradient-to-b from-[#f8fbff] to-[#eef5ff] px-4 py-12 md:py-16">
      <div className="mx-auto max-w-[1180px] text-center">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-[1.5px] text-[#23b24a]">
          Buyer&rsquo;s Guide
        </p>
        <h2 className="text-2xl font-extrabold text-[#111827] md:text-[30px]">
          Before You Buy — A Quick Checklist
        </h2>
        <p className="mx-auto mt-3.5 max-w-[720px] text-[15px] leading-[1.7] text-[#4b5563]">
          Buying a used laptop can feel risky the first time. Before choosing a second hand laptop
          near me, here&apos;s what&apos;s actually worth checking:
        </p>

        <div className="mt-8 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-5">
          {CHECKLIST_ITEMS.map((item) => (
            <article
              key={item.title}
              className="rounded-lg border border-[#c8d8ee] bg-white/70 p-5 shadow-[0_14px_30px_rgba(17,24,39,0.04)]"
            >
              <div className="mb-5 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-gradient-to-br from-[#25c34b] to-[#14a739] text-white shadow-[0_10px_18px_rgba(20,167,57,0.2)]">
                <FaIcon iconClassName={`fa-solid ${item.icon}`} className="text-lg" aria-hidden="true" />
              </div>
              <h3 className="mb-2 text-base font-extrabold leading-snug text-[#111827]">
                {item.title}
              </h3>
              <p className="text-sm leading-[1.65] text-[#4b5563]">{item.text}</p>
            </article>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-[760px] text-[15px] leading-[1.7] text-[#4b5563]">
          Feel free to run through this list yourself before you decide — every laptop at our HSR
          Layout store already passes it.
        </p>
      </div>
    </section>
  );
}
