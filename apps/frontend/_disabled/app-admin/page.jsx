import { fetchAdminApi } from "@/utils/adminServerFetch";

function StatCard({ title, value }) {
  return (
    <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="absolute right-5 top-5 h-8 w-8 rounded-full bg-slate-100" />
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
      <p className="mt-3 text-4xl font-semibold leading-none text-slate-900">{value}</p>
      <p className="mt-2 text-xs text-slate-500">Updated from latest admin data</p>
    </div>
  );
}

function formatCurrency(value) {
  const amount = Number(value);
  const safeValue = Number.isFinite(amount) ? amount : 0;
  return `INR ${safeValue.toLocaleString("en-IN")}`;
}

export default async function AdminDashboardPage() {
  const [productsData, ordersStatsData, categoriesData] = await Promise.all([
    fetchAdminApi("/api/admin/products?limit=1"),
    fetchAdminApi("/api/admin/orders?stats=true"),
    fetchAdminApi("/api/admin/categories"),
  ]);

  const stats = ordersStatsData?.stats || {};
  const totalProducts = Number(productsData?.totalCount || 0);
  const totalOrders = Number(stats.totalOrders || 0);
  const totalCategories = Array.isArray(categoriesData?.categories)
    ? categoriesData.categories.length
    : 0;
  const totalRevenue = formatCurrency(stats.totalRevenue || 0);
  const todayRevenue = formatCurrency(stats.todayRevenue || 0);
  const pendingOrders = Number(stats.pendingOrders || 0);

  return (
    <section>
      <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
      <p className="mt-1 text-sm text-slate-600">Overview of your LaptopEx store.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Total Products" value={totalProducts} />
        <StatCard title="Total Orders" value={totalOrders} />
        <StatCard title="Total Categories" value={totalCategories} />
        <StatCard title="Total Revenue" value={totalRevenue} />
        <StatCard title="Today's Revenue" value={todayRevenue} />
        <StatCard title="Pending Orders" value={pendingOrders} />
      </div>
    </section>
  );
}
