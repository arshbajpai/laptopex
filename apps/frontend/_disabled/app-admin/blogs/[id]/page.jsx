import BlogForm from "@/components/admin/BlogForm";

export default function AdminBlogEditPage({ params }) {
  const blogId = typeof params?.id === "string" ? params.id.trim() : "";
  return <BlogForm blogId={blogId} />;
}
