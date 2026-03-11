"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DEFAULT_HEADER_LOGO_URL } from "@/config/header-settings-defaults";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard" },
  {
    label: "Catalogue",
    children: [
      { href: "/admin/products", label: "All Products" },
      { href: "/admin/products/datasets", label: "Product Data Set" },
      { href: "/admin/categories", label: "Category" },
      { href: "/admin/attributes", label: "Attribute" },
      { href: "/admin/attributes/sets", label: "Attribute Set" },
    ],
  },
  {
    label: "Module",
    children: [
      { href: "/admin/modules/city", label: "City" },
      { href: "/admin/modules/common", label: "Common Sections" },
      { href: "/admin/modules/happy-customers", label: "#HappyCustomers" },
      { href: "/admin/modules/form-configuration", label: "Form Configuration" },
      { href: "/admin/modules/checkout", label: "Checkout & Payments" },
      { href: "/admin/modules/popup", label: "Popup Settings" },
      { href: "/admin/modules/whatsapp-distribution", label: "WhatsApp Leads Distribution" },
      {
        href: "/admin/modules/form-submission-distribution",
        label: "Form Submission Distribution",
      },
      { href: "/admin/modules/header", label: "Header" },
      { href: "/admin/modules/footer", label: "Footer" },
      { href: "/admin/modules/support", label: "Support Tickets" },
      { href: "/admin/modules/support/settings", label: "Support Settings" },
      { href: "/admin/media", label: "Media Library" },
    ],
  },
  {
    label: "Content",
    children: [
      { href: "/admin/blogs", label: "Blogs" },
      { href: "/admin/blog-comments", label: "Blog Comments" },
    ],
  },
  { href: "/admin/pages", label: "Pages" },
  { href: "/admin/city-pages", label: "City Pages" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/reviews", label: "Reviews" },
  {
    label: "SEO Management",
    children: [
      { href: "/admin/seo", label: "SEO Settings" },
      { href: "/admin/seo/redirects", label: "Redirect Manager" },
      { href: "/admin/seo/404-errors", label: "404 Errors" },
    ],
  },
  {
    label: "CRM",
    children: [
      { href: "/admin/crm/dashboard", label: "Dashboard" },
      { href: "/admin/crm/all-leads", label: "All Leads" },
      { href: "/admin/crm/form-leads", label: "Form Leads" },
      { href: "/admin/crm/whatsapp-leads", label: "WhatsApp Leads" },
      { href: "/admin/crm/orders", label: "Orders" },
      { href: "/admin/crm/follow-ups", label: "Follow Ups" },
      { href: "/admin/crm/sales-pipeline", label: "Sales Pipeline" },
      { href: "/admin/crm/reports", label: "Reports" },
      {
        href: "/admin/modules/visitor-crm",
        label: "Visitor Attribution + CRM Analytics",
      },
      { href: "/admin/crm/tracking-ip-exclusions", label: "Tracking IP Exclusions" },
      { href: "/admin/crm/settings", label: "CRM Settings" },
    ],
  },
  {
    label: "Admin",
    children: [
      { href: "/admin/users", label: "User Management" },
      { href: "/admin/profile", label: "My Profile" },
    ],
  },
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
  const [logoUrl, setLogoUrl] = useState(DEFAULT_HEADER_LOGO_URL);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({});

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
      return;
    }
    let mounted = true;
    async function loadHeaderLogo() {
      try {
        const response = await fetch("/api/settings/header", { cache: "no-store" });
        if (!response.ok) {
          return;
        }

        const payload = await response.json();
        const candidate = payload?.settings?.logoUrl || payload?.logoUrl;
        if (mounted && typeof candidate === "string" && candidate.trim()) {
          setLogoUrl(candidate.trim());
        }
      } catch {
        // Keep default logo if request fails.
      }
    }

    loadHeaderLogo();
    return () => {
      mounted = false;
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
          <div className="flex items-center gap-3">
            <Image
              src={logoUrl}
              alt="LaptopEx"
              width={150}
              height={36}
              unoptimized
              className="h-9 w-auto max-w-[150px] object-contain"
            />
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Admin</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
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
                          key={child.href}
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

        <main className="min-w-0 flex-1 pt-3 sm:pt-5 lg:pt-4">{children}</main>
      </div>
    </div>
  );
}
