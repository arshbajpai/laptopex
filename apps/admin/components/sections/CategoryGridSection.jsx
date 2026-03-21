import { fetchFromApi } from "@/utils/serverApi";

export default async function CategoryGridSection() {
  const response = await fetchFromApi("/api/categories");
  const categories = Array.isArray(response?.categories) ? response.categories : [];

  if (categories.length === 0) {
    return null;
  }

  return (
    <section className="px-4">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-2xl font-semibold text-slate-900">Categories</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <a
              key={category._id}
              href={`/${category.slug}`}
              className="rounded-xl border border-slate-200 bg-white p-4 transition hover:shadow-md"
            >
              {category.image ? (
                <img
                  src={category.image}
                  alt={category.name}
                  className="h-36 w-full rounded-lg object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="h-36 rounded-lg bg-slate-100" />
              )}
              <h3 className="mt-3 text-base font-semibold text-slate-900">{category.name}</h3>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
