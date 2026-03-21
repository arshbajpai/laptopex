import sanitizeHtml from "@/utils/sanitizeHtml";

export default function TextBlockSection({ heading, content }) {
  if (!heading && !content) {
    return null;
  }

  const safeHtml = sanitizeHtml(content || "");

  return (
    <section className="mx-auto max-w-4xl px-4">
      {heading ? <h2 className="text-2xl font-semibold text-slate-900">{heading}</h2> : null}
      {safeHtml ? (
        <div
          className="prose prose-slate mt-4 max-w-none"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      ) : null}
    </section>
  );
}
