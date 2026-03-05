import Link from "next/link";
import ProductsTable from "@/components/admin/ProductsTable";
import { fetchAdminApi } from "@/utils/adminServerFetch";

export default async function AdminProductsPage() {
  const data = await fetchAdminApi("/api/admin/products?limit=500");
  const products = Array.isArray(data?.products) ? data.products : [];

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Products</h1>
        <Link
          href="/admin/products/new"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Add Product
        </Link>
      </div>

      <ProductsTable initialProducts={products} />
    </section>
  );
}
