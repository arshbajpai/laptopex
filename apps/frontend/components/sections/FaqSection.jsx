import sanitizeHtml from "@/utils/sanitizeHtml";

export default function FaqSection({ title = "Frequently Asked Questions", faq, items }) {
  const list = Array.isArray(faq) ? faq : Array.isArray(items) ? items : [];

  if (list.length === 0) {
    return null;
  }

  return (
    <section className="px-4">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-2xl font-semibold text-slate-900">{title}</h2>
        <div className="mt-6 space-y-3">
          {list.map((item, index) => {
            const question =
              typeof item?.question === "string" ? item.question.trim() : `Question ${index + 1}`;
            const answer = sanitizeHtml(typeof item?.answer === "string" ? item.answer : "");

            return (
              <details key={`${question}-${index}`} className="rounded-lg border border-slate-200 p-4">
                <summary className="cursor-pointer font-medium text-slate-900">{question}</summary>
                {answer ? (
                  <div
                    className="prose prose-slate mt-3 max-w-none text-sm"
                    dangerouslySetInnerHTML={{ __html: answer }}
                  />
                ) : null}
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
