import CategoryForm from "@/components/admin/CategoryForm";

export default function AdminEditCategoryPage({ params }) {
  return <CategoryForm mode="edit" categoryId={params.id} />;
}
