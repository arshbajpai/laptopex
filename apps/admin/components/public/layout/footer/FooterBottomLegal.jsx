import Link from "next/link";

function renderPolicyLinks(policyLinks = []) {
  return policyLinks.flatMap((link, index) => {
    const separator = index < policyLinks.length - 1 ? ", " : "";
    return [
      <Link key={`${link.label}-${link.href}`} href={link.href} className="text-[#ffc107] hover:underline">
        {link.label}
      </Link>,
      separator,
    ];
  });
}

export default function FooterBottomLegal({
  legalDescription = "",
  gstLabel = "GST Number",
  gstNumber = "",
  policyPrefix = "By using our services, you agree to our",
  policyLinks = [],
  policySuffix = ".",
  copyrightText = "",
}) {
  return (
    <div className="text-center text-[13px] leading-[1.45] text-[#d1d1d1]">
      {legalDescription ? <p className="mb-[10px]">{legalDescription}</p> : null}
      {gstNumber ? (
        <p className="mb-[10px]">
          {gstLabel}: <strong className="text-white">{gstNumber}</strong>
        </p>
      ) : null}
      {policyLinks.length > 0 ? (
        <p className="mb-[10px]">
          {policyPrefix} {renderPolicyLinks(policyLinks)}
          {policySuffix}
        </p>
      ) : null}
      {copyrightText ? <p className="text-[13px] text-white/80">{copyrightText}</p> : null}
    </div>
  );
}
