import FaIcon from "@/components/shared/FaIcon";

const STATS = [
  { icon: "fa-display", color: "#22b34e", title: "Startups & Freelancers" },
  { icon: "fa-building", color: "#2b88c8", title: "IT Offices & Campuses" },
  { icon: "fa-chart-line", color: "#8e44ad", title: "Daily Production Use" },
  { icon: "fa-users", color: "#e67e22", title: "Bulk Corporate Orders" },
];

export default function BangaloreLocalContextSection() {
  return (
    <section id="bangalore-professionals" className="bg-white px-4 py-14 md:py-18">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-7 text-center">
          <p className="mb-3.5 text-xs font-extrabold uppercase tracking-[2.2px] text-[#22b34e]">
            Local Context
          </p>
          <h2 className="text-2xl font-bold text-[#070d25] md:text-[30px]">
            Why Bangalore Professionals Choose LaptopEx
          </h2>
          <p className="mx-auto mt-4 max-w-[920px] text-base leading-[1.7] text-[#4b5563]">
            From startups to large enterprises, LaptopEx helps businesses across Bangalore equip
            their teams with reliable, high-performance laptops — without overspending.
          </p>
        </div>

        <p className="mx-auto max-w-[1040px] text-center text-base leading-[1.72] text-[#2f3744]">
          Running a business means every investment counts. Setting up a new office in HSR Layout,
          growing a team in Whitefield, or managing operations from Electronic City — LaptopEx
          supplies refurbished laptops in Bangalore built for enterprise use, at a fraction of
          new-device pricing.
        </p>
        <p className="mx-auto mt-4 max-w-[1040px] text-center text-base leading-[1.72] text-[#2f3744]">
          Premium configurations for growing teams, remote employees, educational institutions and
          corporate offices. Bulk ordering, GST billing and dedicated business support come standard,
          so IT procurement stays simple.
        </p>

        <div className="mt-9 grid grid-cols-2 gap-y-7 border-t border-[#d8dde6] pt-7 sm:grid-cols-4 sm:gap-x-6">
          {STATS.map((stat) => (
            <div key={stat.title} className="text-center">
              <div className="mx-auto mb-3.5 h-12 w-12" style={{ color: stat.color }}>
                <FaIcon iconClassName={`fa-solid ${stat.icon}`} className="text-3xl" aria-hidden="true" />
              </div>
              <h3 className="text-[15px] font-extrabold leading-tight text-[#4b5563]">
                {stat.title}
              </h3>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-14 max-w-[1180px] space-y-4 md:mt-18">
        <h2 className="text-center text-2xl font-bold text-[#070d25] md:text-[30px]">
          Refurbished Laptops In Bangalore
        </h2>
        <p className="text-base leading-[1.7] text-[#2f3744]">
          A refurbished laptop gives you the performance of a premium business laptop at a
          noticeably lower price than buying new. Built originally for enterprise environments,
          these machines tend to be more durable and better equipped for daily professional
          workloads than typical consumer laptops in the same price range.
        </p>
        <p className="text-base leading-[1.7] text-[#2f3744]">
          Choosing a certified refurbished laptop also means extending the working life of a
          well-built device rather than adding to new-device demand — a smaller, practical way to
          buy smarter.
        </p>
      </div>
    </section>
  );
}
