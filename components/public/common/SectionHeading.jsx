export default function SectionHeading({
  title,
  as: Tag = "h2",
  align = "center",
  titleClassName = "",
  showUnderline = true,
  underlineClassName = "mt-4 h-[6px] w-[280px] max-w-[70%] bg-black md:w-[320px]",
  wrapperClassName = "",
}) {
  const isCenter = align === "center";
  const alignClass = isCenter ? "text-center" : "text-left";
  const underlineAlignClass = isCenter ? "mx-auto" : "";

  return (
    <div className={`${alignClass} ${wrapperClassName}`.trim()}>
      <Tag className={titleClassName}>{title}</Tag>
      {showUnderline ? <div className={`${underlineAlignClass} ${underlineClassName}`.trim()} /> : null}
    </div>
  );
}
