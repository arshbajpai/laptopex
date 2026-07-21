import Image from "next/image";
import Link from "next/link";

const ISO_CERTIFICATE_URL = "https://www.laptopex.com/certificate/laptopex_iso_certificate.pdf";

export default function FooterOfficeInfo({
  logoUrl,
  officeBlocks = [],
  registeredOfficeLabel = "Reg Office",
  registeredOfficeText = "",
}) {
  return (
    <div>
      <Link href="/" className="inline-block">
        <Image
          src={logoUrl}
          alt="LaptopEx"
          width={272}
          height={31}
          unoptimized
          className="mb-5 h-[35px] w-auto"
        />
      </Link>

      <div className="space-y-4 text-base leading-[1.45] text-[#d1d1d1]">
        {officeBlocks.map((office) => (
          <p key={office.title}>
            <strong className="text-[#ffc107]">{office.title}:</strong>
            <br />
            {office.address}
            {office.mapLink ? (
              <>
                <br />
                <a
                  href={office.mapLink}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-2 font-medium text-white hover:text-[#f6b500]"
                >
                  <Image
                    src="/icons/google.svg"
                    alt=""
                    width={16}
                    height={16}
                    aria-hidden="true"
                  />
                  <span>View on Google Maps</span>
                </a>
              </>
            ) : null}
          </p>
        ))}
        {registeredOfficeText ? (
          <p className="pt-1 text-[13px] text-[rgba(209,209,209,0.8)]">
            <strong className="text-[#ffc107]">{registeredOfficeLabel}:</strong>{" "}
            {registeredOfficeText}
          </p>
        ) : null}
        <a
          href={ISO_CERTIFICATE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex max-w-[300px] items-center gap-3 rounded-md border border-white/10 bg-white/[0.06] px-3 py-2.5 text-left transition hover:border-[#ffc107]/55 hover:bg-white/[0.09]"
        >
          <Image
            src="/lp/second-hand-laptop-bangalore/iso-certified-badge.webp"
            alt="LaptopEx ISO 9001:2015 certificate"
            width={44}
            height={44}
            unoptimized
            className="h-11 w-11 rounded-full object-cover"
          />
          <span>
            <span className="block text-sm font-bold text-white">ISO 9001:2015 Certified</span>
            <span className="block text-xs text-white/55">Click to view certificate</span>
          </span>
        </a>
      </div>
    </div>
  );
}
