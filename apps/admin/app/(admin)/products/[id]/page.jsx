import ProductForm from "@/components/admin/ProductForm";

export default function AdminEditProductPage({ params }) {
  return <ProductForm mode="edit" productId={params.id} />;
}
