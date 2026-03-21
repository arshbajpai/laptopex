import Image from "next/image";
import Link from "next/link";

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
          width={180}
          height={35}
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
      </div>
    </div>
  );
}
