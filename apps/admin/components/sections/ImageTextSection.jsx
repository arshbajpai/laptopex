import sanitizeHtml from "@/utils/sanitizeHtml";

export default function ImageTextSection({
  image,
  heading,
  content,
  imagePosition = "left",
}) {
  if (!image && !heading && !content) {
    return null;
  }

  const safeHtml = sanitizeHtml(content || "");
  const imageFirst = imagePosition !== "right";

  return (
    <section className="px-4">
      <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-2 md:items-center">
        {imageFirst ? <SectionImage image={image} heading={heading} /> : null}
        <div>
          {heading ? <h2 className="text-2xl font-semibold text-slate-900">{heading}</h2> : null}
          {safeHtml ? (
            <div
              className="prose prose-slate mt-4 max-w-none"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          ) : null}
        </div>
        {!imageFirst ? <SectionImage image={image} heading={heading} /> : null}
      </div>
    </section>
  );
}

function SectionImage({ image, heading }) {
  if (!image) {
    return <div className="h-64 rounded-xl bg-slate-200" />;
  }

  return (
    <img
      src={image}
      alt={heading || "Section image"}
      className="h-64 w-full rounded-xl object-cover md:h-80"
      loading="lazy"
    />
  );
}
