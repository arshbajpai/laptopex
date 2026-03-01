"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard" },
  {
    label: "Products",
    children: [
      { href: "/admin/products", label: "All Products" },
      { href: "/admin/products/datasets", label: "Product Data Set" },
    ],
  },
  {
    label: "Module",
    children: [
      { href: "/admin/modules/city", label: "City" },
      { href: "/admin/modules/common", label: "Common Sections" },
      { href: "/admin/modules/header", label: "Header" },
      { href: "/admin/modules/footer", label: "Footer" },
      { href: "/admin/media", label: "Media Library" },
    ],
  },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/attributes", label: "Attributes" },
  { href: "/admin/blogs", label: "Blogs" },
  { href: "/admin/pages", label: "Pages" },
  { href: "/admin/city-pages", label: "City Pages" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/seo", label: "SEO" },
];

function isLinkActive(pathname, href) {
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname.startsWith(href);
}

export default function AdminLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const isLoginPage = pathname === "/admin/login";
  if (isLoginPage) {
    return children;
  }

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="mx-auto flex min-h-screen max-w-7xl">
        <aside className="m-4 mr-0 w-64 rounded-r-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="text-xl font-bold text-slate-900">LaptopEx Admin</div>
          <div className="mt-5 border-t border-slate-200" />
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              if (!item.children) {
                const active = isLinkActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`mt-2 block rounded-lg px-3 py-2 text-sm transition-all duration-200 ${
                      active
                        ? "bg-slate-900 font-medium text-white shadow-sm"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              }

              const parentActive = item.children.some((child) => isLinkActive(pathname, child.href));
              return (
                <div key={item.label} className="mt-2">
                  <p
                    className={`px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                      parentActive ? "text-slate-900" : "text-slate-500"
                    }`}
                  >
                    {item.label}
                  </p>
                  <div className="space-y-1">
                    {item.children.map((child) => {
                      const childActive = isLinkActive(pathname, child.href);
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          className={`block rounded-lg px-3 py-2 pl-5 text-sm transition-all duration-200 ${
                            childActive
                              ? "bg-slate-900 font-medium text-white shadow-sm"
                              : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                          }`}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col p-4 pl-6">
          <header className="flex h-16 items-center justify-end rounded-2xl border border-slate-200 bg-white px-6 shadow-sm">
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:bg-slate-700"
            >
              Logout
            </button>
          </header>

          <main className="flex-1 pt-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
