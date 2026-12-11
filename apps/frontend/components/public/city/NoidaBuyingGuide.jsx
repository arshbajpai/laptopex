const sections = [
  ["noida-trendingGrid","Available laptops"], ["noida-priceBands","Prices and configurations"],
  ["noida-uses","Choose by workload"], ["noida-configGuide","Processor, RAM and condition"],
  ["visit-delivery","Store and delivery"], ["noida-brands","Dell, HP and Lenovo"],
  ["noida-safety","Dealer checklist"], ["faq","Frequently asked questions"]
];

export function NoidaGuideIntro({intro}) {
  return <div className="mx-auto max-w-6xl px-4 pb-6 pt-5">
    <nav aria-label="Breadcrumb" className="text-sm text-slate-600"><a href="/" className="underline">Home</a> / <span aria-current="page">2nd Hand Laptop in Noida</span></nav>
    <p className="my-5 max-w-4xl leading-7 text-slate-700">{intro}</p>
    <nav aria-label="On this page" className="rounded-xl border border-slate-200 bg-slate-50 p-5"><strong>On this page</strong>
      <ul className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">{sections.map(([id,label])=><li key={id}><a className="text-[#0b5985] underline underline-offset-2" href={`#${id}`}>{label}</a></li>)}</ul>
    </nav>
  </div>;
}

const uses = [
  ["Office work", "For MS Office, email, browsing and meetings, compare business laptops with an SSD and at least 8 GB RAM. If you work from home, connect the monitor or headset you use and test a video call before choosing."],
  ["Students", "For classes, assignments and research, pay attention to battery condition, weight and Wi-Fi. For coding courses, check the required tools: a browser-based course and a local Android emulator make very different demands on memory."],
  ["Business professionals", "For larger spreadsheets, virtual meetings and several business applications at once, shortlist 16 GB configurations. If you travel between offices in Noida, check USB-C charging, the weight with the charger and the ports your dock needs."],
  ["Everyday use", "For email, streaming and basic documents, try the screen, speakers and keyboard first. An SSD can make a modest laptop feel responsive. Choose storage based on how many photos and files you keep locally."]
];

export function NoidaUseCases() {
  return <section id="noida-uses" className="scroll-mt-24 bg-[#f3f5f8] px-4 py-10">
    <div className="mx-auto max-w-5xl"><h2 className="text-2xl font-extrabold text-[#071b30] md:text-3xl">Second Hand Laptops in Noida for Different Requirements</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{uses.map(([title,body])=><div key={title} className="rounded-xl border border-slate-200 bg-white p-5"><h3 className="text-lg font-bold">{title}</h3><p className="mt-2 leading-7 text-slate-700">{body}</p></div>)}</div>
      <a href="#noida-trendingGrid" className="mt-5 inline-flex rounded-lg bg-[#112f48] px-5 py-3 font-bold text-white">Explore 2nd Hand Laptops in Noida</a>
    </div>
  </section>;
}
