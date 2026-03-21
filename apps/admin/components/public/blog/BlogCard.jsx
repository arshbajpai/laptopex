import Image from "next/image";
import Link from "next/link";
import slugify from "@/utils/slugify";

function toDateText(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function BlogCard({ blog }) {
  if (!blog) {
    return null;
  }

  const title = typeof blog.title === "string" ? blog.title.trim() : "";
  const publishedAtText = toDateText(blog.publishedAt);
  const authorName = typeof blog.author === "string" && blog.author.trim() ? blog.author.trim() : "Laptopex";
  const authorSlug =
    typeof blog.authorSlug === "string" && blog.authorSlug.trim() ? blog.authorSlug.trim() : "laptopex";
  const categoryNames =
    Array.isArray(blog.categories) && blog.categories.length > 0
      ? blog.categories
      : blog.category
        ? [blog.category]
        : [];
  const categorySlugs =
    Array.isArray(blog.categorySlugs) && blog.categorySlugs.length > 0
      ? blog.categorySlugs
      : blog.categorySlug
        ? [blog.categorySlug]
        : [];
  const categoryPairs = categoryNames
    .map((name, index) => ({
      name,
      slug: categorySlugs[index] || slugify(name),
    }))
    .filter((item) => item.name && item.slug);

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <Link href={`/${blog.slug}`} className="block">
        {blog.featuredImage ? (
          <Image
            src={blog.featuredImage}
            alt={blog.title}
            width={720}
            height={416}
            unoptimized
            className="h-52 w-full object-cover"
          />
        ) : (
          <div className="h-52 w-full bg-slate-100" />
        )}
      </Link>

      <div className="p-4">
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          {categoryPairs.map((category) => (
            <Link
              key={`blog-card-category-${category.slug}`}
              href={`/${category.slug}`}
              className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
            >
              {category.name}
            </Link>
          ))}
          <Link
            href={`/author/${authorSlug}`}
            className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
          >
            By {authorName}
          </Link>
          {publishedAtText ? <span>{publishedAtText}</span> : null}
        </div>

        <Link href={`/${blog.slug}`} className="block">
          <h3 className="line-clamp-2 text-lg font-semibold text-slate-900">{blog.title}</h3>
        </Link>

        {blog.excerpt ? (
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{blog.excerpt}</p>
        ) : null}

        <Link
          href={`/${blog.slug}`}
          aria-label={`Read more about ${title}`}
          className="mt-3 inline-flex items-center text-sm font-semibold text-slate-900 hover:text-slate-700"
        >
          Read full article
        </Link>
      </div>
    </article>
  );
}
