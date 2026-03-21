import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

function getCommentPage(searchParams) {
  const value = searchParams?.commentPage;
  if (Array.isArray(value)) {
    return value[0];
  }
  return typeof value === "string" ? value : "";
}

export default function LegacyBlogSlugPage({ params, searchParams }) {
  const slug = typeof params?.slug === "string" ? params.slug.trim() : "";
  if (!slug) {
    redirect("/blogs");
  }

  const commentPage = getCommentPage(searchParams)?.trim();
  const query = commentPage ? `?commentPage=${encodeURIComponent(commentPage)}` : "";
  redirect(`/${slug}${query}`);
}
