export default function FooterSupportInfo({
  title = "Contact Support",
  email = "",
  phone = "",
}) {
  return (
    <div className="mt-[30px] border-t border-white/20 pt-5 text-base leading-[1.45] text-white">
      <h5 className="mb-[10px] text-[16px] font-bold">{title}</h5>
      {email ? (
        <p className="mb-2">
          <strong>Email:</strong>{" "}
          <a href={`mailto:${email}`} className="font-medium text-white hover:text-[#ffc107]">
            {email}
          </a>
        </p>
      ) : null}
      {phone ? (
        <p>
          <strong>Call:</strong>{" "}
          <a href={`tel:${phone.replace(/\s+/g, "")}`} className="font-medium text-white hover:text-[#ffc107]">
            {phone}
          </a>
        </p>
      ) : null}
    </div>
  );
}
