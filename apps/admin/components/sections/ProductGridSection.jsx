import { fetchFromApi } from "@/utils/serverApi";

function parseBooleanValue(value) {
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "string") {
    const normalized = value.toLowerCase().trim();
    if (normalized === "true" || normalized === "false") {
      return normalized;
    }
  }
  return null;
}

export default async function ProductGridSection({
  categorySlug,
  limit = 8,
  featured,
  bestSeller,
}) {
  const params = new URLSearchParams();
  const limitNumber = Number(limit);
  const safeLimit = Number.isFinite(limitNumber) && limitNumber > 0 ? Math.min(limitNumber, 50) : 8;

  params.set("limit", String(safeLimit));
  params.set("sort", "newest");

  if (categorySlug && typeof categorySlug === "string") {
    params.set("categorySlug", categorySlug.trim());
  }

  const featuredValue = parseBooleanValue(featured);
  if (featuredValue) {
    params.set("featured", featuredValue);
  }

  const bestSellerValue = parseBooleanValue(bestSeller);
  if (bestSellerValue) {
    params.set("bestSeller", bestSellerValue);
  }

  const response = await fetchFromApi(`/api/products?${params.toString()}`);
  const products = Array.isArray(response?.products) ? response.products : [];

  if (products.length === 0) {
    return null;
  }

  return (
    <section className="px-4">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-2xl font-semibold text-slate-900">Products</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <a
              key={product._id}
              href={`/product/${product.slug}`}
              className="rounded-xl border border-slate-200 bg-white p-4 transition hover:shadow-md"
            >
              {product.images?.[0] ? (
                <img
                  src={product.images[0]}
                  alt={product.title}
                  className="h-40 w-full rounded-lg object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="h-40 rounded-lg bg-slate-100" />
              )}
              <h3 className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900">
                {product.title}
              </h3>
              <p className="mt-2 text-sm font-medium text-slate-700">INR {product.basePrice}</p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
