import Link from "next/link";

export default function FooterColumnLinks({ title, links = [] }) {
  const linkClass =
    "text-[#d1d1d1] transition-all duration-300 hover:pl-[5px] hover:text-[#ffc107]";

  return (
    <div>
      <h5 className="inline-block border-b-2 border-[#ffc107] pb-[5px] text-[18px] font-bold leading-none text-white">
        {title}
      </h5>
      <ul className="mt-5 list-none space-y-2 pl-0 text-base leading-[1.45]">
        {links.map((link) => (
          <li key={link.label}>
            <Link href={link.href} className={linkClass}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
