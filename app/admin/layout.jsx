"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { canUserViewPermission } from "@/utils/adminPermissionChecks";

const ADMIN_DASHBOARD_LOGO_URL =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/media-library/1773191762473-3fb18f78720a.png";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard", accessKey: "dashboard.overview" },
  {
    label: "Catalogue",
    children: [
      { href: "/admin/products", label: "All Products", accessKey: "catalogue.products" },
      { href: "/admin/products/datasets", label: "Product Data Set", accessKey: "catalogue.product_datasets" },
      { href: "/admin/categories", label: "Category", accessKey: "catalogue.categories" },
      { href: "/admin/attributes", label: "Attribute", accessKey: "catalogue.attributes" },
      { href: "/admin/attributes/sets", label: "Attribute Set", accessKey: "catalogue.attribute_sets" },
    ],
  },
  {
    label: "CMS",
    children: [
      { href: "/admin/modules/city", label: "City", accessKey: "cms.city" },
      { href: "/admin/pages", label: "Pages", accessKey: "cms.pages" },
      { href: "/admin/city-pages", label: "City Pages", accessKey: "cms.city_pages" },
      { href: "/admin/modules/common", label: "Common Sections", accessKey: "cms.common_sections" },
      { href: "/admin/modules/header", label: "Header", accessKey: "cms.header" },
      { href: "/admin/modules/footer", label: "Footer", accessKey: "cms.footer" },
    ],
  },
  {
    label: "Module",
    children: [
      { href: "/admin/modules/happy-customers", label: "#HappyCustomers", accessKey: "module.happy_customers" },
      { href: "/admin/modules/google-reviews", label: "Google Reviews", accessKey: "module.google_reviews" },
      { href: "/admin/modules/checkout", label: "Checkout & Payments", accessKey: "module.checkout_payments" },
      { href: "/admin/modules/smtp", label: "SMTP Settings", accessKey: "module.smtp_settings" },
      { href: "/admin/media", label: "Media Library", accessKey: "module.media_library" },
    ],
  },
  {
    label: "Inventory",
    children: [
      { href: "/admin/inventory", label: "Dashboard", accessKey: "inventory.dashboard" },
      { href: "/admin/inventory/items", label: "Laptop Units", accessKey: "inventory.items" },
      { href: "/admin/inventory/part-stock", label: "Parts Stock", accessKey: "inventory.part_stock" },
      { href: "/admin/inventory/masters", label: "Masters", accessKey: "inventory.masters" },
    ],
  },
  {
    label: "Blog Management",
    children: [
      { href: "/admin/blogs", label: "Blogs", accessKey: "blog.blogs" },
      { href: "/admin/blogs/categories", label: "Blog Categories", accessKey: "blog.blogs" },
      { href: "/admin/blog-comments", label: "Blog Comments", accessKey: "blog.comments" },
    ],
  },
  {
    label: "Lead Configuration",
    children: [
      {
        href: "/admin/modules/whatsapp-distribution",
        label: "WhatsApp Leads Distribution",
        accessKey: "lead.whatsapp_distribution",
      },
      {
        href: "/admin/modules/form-submission-distribution",
        label: "Form Submission Distribution",
        accessKey: "lead.form_submission_distribution",
      },
      { href: "/admin/modules/form-configuration", label: "Form Settings", accessKey: "lead.form_settings" },
      { href: "/admin/modules/popup", label: "Popup Settings", accessKey: "lead.popup_settings" },
    ],
  },
  {
    label: "Support",
    children: [
      { href: "/admin/modules/support", label: "Support Tickets", accessKey: "support.tickets" },
      {
        href: "/admin/modules/support/settings",
        label: "Support Settings",
        accessKey: "support.settings",
      },
    ],
  },
  { href: "/admin/orders", label: "Orders", accessKey: "commerce.orders" },
  { href: "/admin/reviews", label: "Reviews", accessKey: "commerce.reviews" },
  {
    label: "SEO Management",
    children: [
      { href: "/admin/seo", label: "SEO Settings", accessKey: "seo.settings" },
      { href: "/admin/seo/redirects", label: "Redirect Manager", accessKey: "seo.redirects" },
      { href: "/admin/seo/404-errors", label: "404 Errors", accessKey: "seo.not_found_logs" },
    ],
  },
  {
    label: "CRM",
    children: [
      { href: "/admin/crm/dashboard", label: "Dashboard", accessKey: "crm.dashboard" },
      { href: "/admin/crm/all-leads", label: "All Leads", accessKey: "crm.all_leads" },
      { href: "/admin/crm/form-leads", label: "Form Leads", accessKey: "crm.form_leads" },
      {
        href: "/admin/crm/whatsapp-leads",
        label: "WhatsApp Leads",
        accessKey: "crm.whatsapp_leads",
      },
      { href: "/admin/crm/orders", label: "Orders", accessKey: "crm.orders" },
      { href: "/admin/crm/follow-ups", label: "Follow Ups", accessKey: "crm.follow_ups" },
      {
        href: "/admin/crm/sales-pipeline",
        label: "Sales Pipeline",
        accessKey: "crm.sales_pipeline",
      },
      { href: "/admin/crm/reports", label: "Reports", accessKey: "crm.reports" },
      {
        href: "/admin/modules/visitor-crm",
        label: "Visitor Attribution + CRM Analytics",
        accessKey: "crm.visitor_analytics",
      },
      {
        href: "/admin/crm/tracking-ip-exclusions",
        label: "Tracking IP Exclusions",
        accessKey: "crm.tracking_ip_exclusions",
      },
      { href: "/admin/crm/settings", label: "CRM Settings", accessKey: "crm.settings" },
    ],
  },
  {
    label: "Admin",
    children: [
      { href: "/admin/users", label: "User Management", accessKey: "admin.users" },
      { href: "/admin/client-management", label: "Client Management", accessKey: "admin.users" },
      { href: "/admin/roles", label: "Role Management", accessKey: "admin.roles" },
      { href: "/admin/profile", label: "My Profile", accessKey: "admin.profile" },
    ],
  },
];

const ROUTE_ACCESS_OVERRIDES = [
  { prefix: "/admin/crm/leads/", accessKey: "crm.all_leads" },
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
  const [logoUrl] = useState(ADMIN_DASHBOARD_LOGO_URL);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({});
  const [adminPermissions, setAdminPermissions] = useState([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);

  const isLoginPage = pathname === "/admin/login";

  const navGroupDefaults = useMemo(() => {
    const defaults = {};
    NAV_ITEMS.forEach((item) => {
      if (item.children) {
        defaults[item.label] = item.children.some((child) => isLinkActive(pathname, child.href));
      }
    });
    return defaults;
  }, [pathname]);

  const filteredNavItems = useMemo(() => {
    const hasAccess = (accessKey) => {
      if (!accessKey) {
        return true;
      }
      if (isSuperAdmin) {
        return true;
      }
      return canUserViewPermission(adminPermissions, accessKey);
    };

    return NAV_ITEMS.map((item) => {
      if (!item.children) {
        return hasAccess(item.accessKey) ? item : null;
      }
      const children = item.children.filter((child) => hasAccess(child.accessKey));
      if (children.length === 0) {
        return null;
      }
      return { ...item, children };
    }).filter(Boolean);
  }, [adminPermissions, isSuperAdmin]);

  const flatNavRoutes = useMemo(
    () =>
      NAV_ITEMS.flatMap((item) => {
        if (item.children) {
          return item.children.map((child) => ({
            href: child.href,
            accessKey: child.accessKey || "",
          }));
        }
        return [{ href: item.href, accessKey: item.accessKey || "" }];
      }),
    [],
  );

  const currentRouteAccessKey = useMemo(() => {
    if (isLoginPage) {
      return "";
    }

    const overrideMatch = ROUTE_ACCESS_OVERRIDES.find((route) => pathname.startsWith(route.prefix));
    if (overrideMatch) {
      return overrideMatch.accessKey;
    }

    const matchedRoute = flatNavRoutes
      .filter((route) => {
        if (pathname === route.href) {
          return true;
        }
        if (route.href === "/admin") {
          return false;
        }
        return pathname.startsWith(`${route.href}/`);
      })
      .sort((left, right) => right.href.length - left.href.length)[0];
    return matchedRoute?.accessKey || "";
  }, [flatNavRoutes, isLoginPage, pathname]);

  const hasCurrentPageAccess = useMemo(() => {
    if (isLoginPage || isSuperAdmin || !permissionsLoaded) {
      return true;
    }
    if (!currentRouteAccessKey) {
      return true;
    }
    return canUserViewPermission(adminPermissions, currentRouteAccessKey);
  }, [adminPermissions, currentRouteAccessKey, isLoginPage, isSuperAdmin, permissionsLoaded]);

  useEffect(() => {
    if (isLoginPage) {
      return;
    }
    setOpenGroups((previous) => {
      const next = { ...previous };
      Object.entries(navGroupDefaults).forEach(([key, isActive]) => {
        if (next[key] === undefined || isActive) {
          next[key] = isActive;
        }
      });
      return next;
    });
  }, [isLoginPage, navGroupDefaults]);

  useEffect(() => {
    if (isLoginPage) {
      return;
    }
    setMobileSidebarOpen(false);
  }, [isLoginPage, pathname]);

  useEffect(() => {
    if (isLoginPage) {
      setPermissionsLoaded(true);
      return;
    }

    let ignore = false;
    (async () => {
      try {
        const response = await fetch("/api/admin/profile", { method: "GET", cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.success || ignore) {
          if (!ignore) {
            setPermissionsLoaded(true);
          }
          return;
        }
        const profile = data.profile || {};
        setAdminPermissions(Array.isArray(profile.permissions) ? profile.permissions : []);
        setIsSuperAdmin(Boolean(profile.role === "super_admin" || profile.role === "admin"));
      } catch {
        // Ignore profile access failure.
      } finally {
        if (!ignore) {
          setPermissionsLoaded(true);
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [isLoginPage]);

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.push("/admin/login");
      router.refresh();
    }
  }

  const isSidebarOpen = mobileSidebarOpen || desktopSidebarOpen;

  if (isLoginPage) {
    return children;
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <div
        className="fixed left-0 top-0 z-40 hidden h-screen w-5 lg:block"
        onMouseEnter={() => setDesktopSidebarOpen(true)}
      />

      {mobileSidebarOpen ? (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
        />
      ) : null}

      <aside
        onMouseEnter={() => setDesktopSidebarOpen(true)}
        onMouseLeave={() => setDesktopSidebarOpen(false)}
        className={`fixed left-0 top-0 z-50 flex h-screen w-[280px] flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-300 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="border-b border-slate-200 px-5 py-5">
          <div className="flex items-center">
            <Image
              src={logoUrl}
              alt="LaptopEx"
              width={240}
              height={64}
              unoptimized
              className="h-12 w-full object-contain object-left"
            />
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {filteredNavItems.map((item) => {
            if (!item.children) {
              const active = isLinkActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-xl px-3 py-2.5 text-sm transition ${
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
            const expanded = Boolean(openGroups[item.label]);
            return (
              <div key={item.label} className="rounded-xl border border-slate-200/80 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((previous) => ({
                      ...previous,
                      [item.label]: !previous[item.label],
                    }))
                  }
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    parentActive ? "text-slate-900" : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  <span>{item.label}</span>
                  <svg
                    className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : "rotate-0"}`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.51a.75.75 0 0 1-1.08 0l-4.25-4.51a.75.75 0 0 1 .02-1.06Z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
                <div
                  className={`${
                    expanded ? "max-h-[70vh] overflow-y-auto pb-2" : "max-h-0 overflow-hidden"
                  } transition-all duration-200`}
                >
                  <div className="space-y-1 px-2">
                    {item.children.map((child) => {
                      const childActive = isLinkActive(pathname, child.href);
                      return (
                        <Link
                          key={`${child.href}:${child.label}`}
                          href={child.href}
                          className={`block rounded-lg px-3 py-2 text-sm transition ${
                            childActive
                              ? "bg-slate-900 font-medium text-white shadow-sm"
                              : "text-slate-700 hover:bg-white hover:text-slate-900"
                          }`}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700"
          >
            Logout
          </button>
        </div>
      </aside>

      <div className="mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-3 py-3 sm:px-4">
        <header className="sticky top-3 z-30 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path d="M3 5.75A.75.75 0 0 1 3.75 5h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 5.75Zm0 4.25a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 10Zm0 4.25a.75.75 0 0 1 .75-.75h8.5a.75.75 0 0 1 0 1.5h-8.5a.75.75 0 0 1-.75-.75Z" />
              </svg>
            </button>
            <span className="text-sm font-medium text-slate-700">Admin Menu</span>
          </div>
        </header>

        <main className="min-w-0 flex-1 pt-3 sm:pt-5 lg:pt-4">
          {hasCurrentPageAccess ? (
            children
          ) : (
            <section className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-8 text-center">
              <h1 className="text-xl font-semibold text-rose-700">Access Denied</h1>
              <p className="mt-2 text-sm text-rose-700/90">
                You do not have permission to view this page. Contact Super Admin to update your role access.
              </p>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
