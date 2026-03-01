export default function QuoteLeadForm({
  formClassName = "mt-5 space-y-4",
  radioName = "lookingFor",
  showLookingFor = true,
  lookingForLabel = "Looking For:",
  individualLabel = "Individual",
  corporateLabel = "Corporate",
  groupClassName = "flex flex-wrap items-center gap-4 text-white",
  inputClassName = "h-12 w-full border-0 bg-[#efefef] px-4 text-[16px] text-[#303030] placeholder:text-[#7a7a7a] focus:outline-none",
  textareaClassName = "w-full border-0 bg-[#efefef] px-4 py-3 text-[16px] text-[#303030] placeholder:text-[#7a7a7a] focus:outline-none",
  namePlaceholder = "Name",
  emailPlaceholder = "Email",
  phonePlaceholder = "Mobile Number",
  messagePlaceholder = "Message",
  textareaRows = 4,
  submitClassName = "inline-flex h-11 items-center justify-center rounded-[4px] bg-[#ff9800] px-8 text-[16px] font-bold text-white transition hover:bg-[#ea8a00]",
  submitLabel = "Submit",
}) {
  return (
    <form className={formClassName}>
      {showLookingFor ? (
        <div className={groupClassName}>
          <span className="text-[16px] font-bold text-[#ffb300]">{lookingForLabel}</span>
          <label className="inline-flex items-center gap-2 text-[14px]">
            <input type="radio" name={radioName} className="h-4 w-4" defaultChecked />
            {individualLabel}
          </label>
          <label className="inline-flex items-center gap-2 text-[14px]">
            <input type="radio" name={radioName} className="h-4 w-4" />
            {corporateLabel}
          </label>
        </div>
      ) : null}

      <input type="text" name="name" placeholder={namePlaceholder} className={inputClassName} />
      <input type="email" name="email" placeholder={emailPlaceholder} className={inputClassName} />
      <input type="tel" name="phone" placeholder={phonePlaceholder} className={inputClassName} />
      <textarea
        name="message"
        rows={textareaRows}
        placeholder={messagePlaceholder}
        className={textareaClassName}
      />

      <button type="submit" className={submitClassName}>
        {submitLabel}
      </button>
    </form>
  );
}
