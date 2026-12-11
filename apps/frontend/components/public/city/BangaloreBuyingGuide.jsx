const links = [
  ["bangalore-stock", "Available laptops"], ["bangalore-uses", "Choose by workload"],
  ["lowest-price-guarantee", "Compare prices"], ["buyer-checklist", "Inspection checklist"],
  ["refurbished-laptop-brands", "Dell, HP and Lenovo"], ["visit-delivery", "HSR Layout store and delivery"],
  ["bangalore-professionals", "Bulk and corporate orders"], ["faq", "FAQs"]
];

export function BangaloreContents() {
  return <div className="mx-auto max-w-6xl px-4 py-6">
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-slate-600"><a href="/" className="underline">Home</a> / <span aria-current="page">2nd Hand Laptop in Bangalore</span></nav>
    <nav aria-label="On this page" className="rounded-xl border border-slate-200 bg-white p-5">
      <strong>On this page</strong><ul className="mt-3 grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {links.map(([id,label])=><li key={id}><a className="text-[#0b5985] underline underline-offset-2" href={`#${id}`}>{label}</a></li>)}
      </ul>
    </nav>
  </div>;
}

const workloads = [
  ["IT professionals", "Bring the project you actually build. Open the IDE, start your local services and run your usual test suite. For development with containers or virtual machines, compare 16 GB or upgradeable models and leave enough SSD space for images and dependencies."],
  ["Startups and small businesses", "For email, documents and video meetings, a business laptop with 8 GB RAM and an SSD is a practical starting point. Give developers and analysts a separate shortlist. A pilot machine can reveal webcam, dock or software issues before you order ten more."],
  ["Students", "Check the requirements for your course before paying for extra hardware. Browser-based assignments and presentations have different needs from CAD or an Android emulator. If you commute, try the weight with the charger and ask for the battery-health reading."],
  ["Working from home", "Join a test call with your headset, share a browser tab and connect your external screen. Doing all three together is a better test of your setup than opening one application on its own."],
  ["Everyday users", "For browsing, streaming and documents, prioritise an SSD, a readable screen and a keyboard you like. Choose storage around the files you keep locally; cloud-based work may leave more of your budget for a lighter machine."]
];

export function BangaloreWorkloads() {
  return <section id="bangalore-uses" className="scroll-mt-24 bg-slate-50 px-4 py-12">
    <div className="mx-auto max-w-6xl">
      <h2 className="text-2xl font-extrabold text-[#071b30] md:text-3xl">Second Hand Laptops in Bangalore for Different Users</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">{workloads.map(([title,body])=><article key={title} className="rounded-xl border border-slate-200 bg-white p-5"><h3 className="text-lg font-bold">{title}</h3><p className="mt-2 leading-7 text-slate-700">{body}</p></article>)}</div>
      <p className="mt-5"><a href="#bangalore-stock" className="inline-block rounded-lg bg-[#173853] px-5 py-3 font-bold text-white">Explore 2nd Hand Laptops in Bangalore</a></p>
    </div>
  </section>;
}

export function BangalorePriceChecks() {
  return <div className="mx-auto max-w-4xl px-4 pb-6 text-left text-slate-700">
    <h3 className="my-4 text-xl font-bold text-slate-900">How to compare laptop prices before buying</h3>
    <table className="w-full table-fixed border-collapse bg-white text-sm leading-6 [&_td]:border [&_td]:p-3 [&_th]:border [&_th]:p-3">
      <thead className="bg-slate-100"><tr><th scope="col">If two listings differ in…</th><th scope="col">Ask this before choosing</th></tr></thead>
      <tbody>{[
        ["Price for the same model","Do both quotes include the same RAM, SSD, charger and warranty?"],
        ["Processor badge","What is the full processor model and generation, and does it support your applications?"],
        ["Display or battery","Can you inspect the panel, see the battery-health reading and confirm any recorded wear?"],
        ["After-sales support","Who handles a fault, what is excluded and how do you start a return?"]
      ].map(([factor,check])=><tr key={factor}><th scope="row">{factor}</th><td>{check}</td></tr>)}</tbody>
    </table>
    <p className="mt-4 leading-7">Check the <a className="underline" href="/3-year-warranty/">on-site warranty</a>, <a className="underline" href="/20-day-return-policy/">return and replacement terms</a> and <a className="underline" href="/pay-after-delivery/">Pay After Delivery eligibility</a> for your order. For a team purchase, request a <a className="underline" href="/corporates/">corporate laptop quote</a>.</p>
  </div>;
}
