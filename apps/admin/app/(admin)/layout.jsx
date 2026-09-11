"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { canUserViewPermission } from "@/utils/adminPermissionChecks";

const ADMIN_DASHBOARD_LOGO_URL =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/media-library/1773191762473-3fb18f78720a.png";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", accessKey: "dashboard.overview" },
  { href: "/modules/team-discussion", label: "Team Discussion" },
  {
    label: "Catalogue",
    children: [
      { href: "/products", label: "All Products", accessKey: "catalogue.products" },
      { href: "/products/datasets", label: "Product Data Set", accessKey: "catalogue.product_datasets" },
      { href: "/categories", label: "Category", accessKey: "catalogue.categories" },
      { href: "/attributes", label: "Attribute", accessKey: "catalogue.attributes" },
      { href: "/attributes/sets", label: "Attribute Set", accessKey: "catalogue.attribute_sets" },
    ],
  },
  {
    label: "CMS",
    children: [
      { href: "/modules/city", label: "City", accessKey: "cms.city" },
      { href: "/pages", label: "Pages", accessKey: "cms.pages" },
      { href: "/city-pages", label: "City Pages", accessKey: "cms.city_pages" },
      { href: "/modules/common", label: "Common Sections", accessKey: "cms.common_sections" },
      { href: "/modules/header", label: "Header", accessKey: "cms.header" },
      { href: "/modules/footer", label: "Footer", accessKey: "cms.footer" },
    ],
  },
  {
    label: "Module",
    children: [
      { href: "/modules/happy-customers", label: "#HappyCustomers", accessKey: "module.happy_customers" },
      { href: "/modules/google-reviews", label: "Google Reviews", accessKey: "module.google_reviews" },
      { href: "/modules/checkout", label: "Checkout & Payments", accessKey: "module.checkout_payments" },
      { href: "/modules/smtp", label: "SMTP Settings", accessKey: "module.smtp_settings" },
      { href: "/modules/captcha", label: "Captcha Setting", accessKey: "module.captcha_settings" },
      { href: "/media", label: "Media Library", accessKey: "module.media_library" },
    ],
  },
  {
    label: "Inventory",
    children: [
      { href: "/inventory", label: "Dashboard", accessKey: "inventory.dashboard" },
      { href: "/inventory/items", label: "Laptops Inventory", accessKey: "inventory.items" },
      { href: "/inventory/procurements", label: "Order Create", accessKey: "inventory.procurements" },
      { href: "/inventory/part-stock", label: "Parts Stock", accessKey: "inventory.part_stock" },
      { href: "/inventory/masters", label: "Masters", accessKey: "inventory.masters" },
    ],
  },
  {
    label: "Blog Management",
    children: [
      { href: "/blogs", label: "Blogs", accessKey: "blog.blogs" },
      { href: "/blogs/categories", label: "Blog Categories", accessKey: "blog.blogs" },
      { href: "/blog-comments", label: "Blog Comments", accessKey: "blog.comments" },
    ],
  },
  {
    label: "Lead Configuration",
    children: [
      {
        href: "/modules/whatsapp-distribution",
        label: "WhatsApp Leads Distribution",
        accessKey: "lead.whatsapp_distribution",
      },
      {
        href: "/modules/form-submission-distribution",
        label: "Form Submission Distribution",
        accessKey: "lead.form_submission_distribution",
      },
      { href: "/modules/form-configuration", label: "Form Settings", accessKey: "lead.form_settings" },
      { href: "/modules/popup", label: "Popup Settings", accessKey: "lead.popup_settings" },
    ],
  },
  {
    label: "Support",
    children: [
      { href: "/modules/support", label: "Support Tickets", accessKey: "support.tickets" },
      {
        href: "/modules/support/settings",
        label: "Support Settings",
        accessKey: "support.settings",
      },
    ],
  },
  { href: "/orders", label: "Web Orders", accessKey: "commerce.orders" },
  { href: "/reviews", label: "Reviews", accessKey: "commerce.reviews" },
  {
    label: "SEO Management",
    children: [
      { href: "/seo", label: "SEO Settings", accessKey: "seo.settings" },
      { href: "/seo/redirects", label: "Redirect Manager", accessKey: "seo.redirects" },
      { href: "/seo/404-errors", label: "404 Errors", accessKey: "seo.not_found_logs" },
    ],
  },
  {
    label: "CRM",
    children: [
      { href: "/crm/dashboard", label: "Dashboard", accessKey: "crm.dashboard" },
      { href: "/crm/all-leads", label: "All Leads", accessKey: "crm.all_leads" },
      { href: "/crm/form-leads", label: "Form Leads", accessKey: "crm.form_leads" },
      {
        href: "/crm/whatsapp-leads",
        label: "WhatsApp Leads",
        accessKey: "crm.whatsapp_leads",
      },
      { href: "/crm/orders", label: "Orders", accessKey: "crm.orders" },
      { href: "/crm/follow-ups", label: "Follow Ups", accessKey: "crm.follow_ups" },
      {
        href: "/crm/sales-pipeline",
        label: "Sales Pipeline",
        accessKey: "crm.sales_pipeline",
      },
      { href: "/crm/reports", label: "Reports", accessKey: "crm.reports" },
      {
        href: "/crm/google-conversions",
        label: "Google Conversions",
        accessKey: "crm.google_conversions",
      },
      {
        href: "/modules/visitor-crm",
        label: "Visitor Attribution + CRM Analytics",
        accessKey: "crm.visitor_analytics",
      },
      {
        href: "/crm/tracking-ip-exclusions",
        label: "Tracking IP Exclusions",
        accessKey: "crm.tracking_ip_exclusions",
      },
      { href: "/crm/settings", label: "CRM Settings", accessKey: "crm.settings" },
    ],
  },
  {
    label: "Admin",
    children: [
      { href: "/users", label: "User Management", accessKey: "admin.users" },
      { href: "/client-management", label: "Client Management", accessKey: "admin.users" },
      { href: "/roles", label: "Role Management", accessKey: "admin.roles" },
      { href: "/profile", label: "My Profile", accessKey: "admin.profile" },
    ],
  },
];

const ROUTE_ACCESS_OVERRIDES = [
  { prefix: "/crm/leads/", accessKey: "crm.all_leads" },
];

const MAIN_MENU_ICON_KIND = {
  Dashboard: "dashboard",
  Catalogue: "catalogue",
  CMS: "cms",
  Module: "module",
  Inventory: "inventory",
  "Blog Management": "blog",
  "Lead Configuration": "lead",
  Support: "support",
  "Team Discussion": "support",
  "Web Orders": "orders",
  Reviews: "reviews",
  "SEO Management": "seo",
  CRM: "crm",
  Admin: "admin",
};

function MenuIcon({ kind = "default", className = "" }) {
  const baseClass = `h-4 w-4 shrink-0 ${className}`.trim();

  if (kind === "dashboard") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M3 3.75A1.75 1.75 0 0 1 4.75 2h4.5A1.75 1.75 0 0 1 11 3.75v4.5A1.75 1.75 0 0 1 9.25 10h-4.5A1.75 1.75 0 0 1 3 8.25v-4.5Zm0 8A1.75 1.75 0 0 1 4.75 10h4.5A1.75 1.75 0 0 1 11 11.75v4.5A1.75 1.75 0 0 1 9.25 18h-4.5A1.75 1.75 0 0 1 3 16.25v-4.5Zm8-8A1.75 1.75 0 0 1 12.75 2h2.5A1.75 1.75 0 0 1 17 3.75v2.5A1.75 1.75 0 0 1 15.25 8h-2.5A1.75 1.75 0 0 1 11 6.25v-2.5Zm0 8A1.75 1.75 0 0 1 12.75 10h2.5A1.75 1.75 0 0 1 17 11.75v4.5A1.75 1.75 0 0 1 15.25 18h-2.5A1.75 1.75 0 0 1 11 16.25v-4.5Z" />
      </svg>
    );
  }

  if (kind === "catalogue") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M4.5 3A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H9V3H4.5Zm6 0v14h5A1.5 1.5 0 0 0 17 15.5v-11A1.5 1.5 0 0 0 15.5 3h-5Z" />
      </svg>
    );
  }

  if (kind === "cms" || kind === "module") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M2.75 3A1.75 1.75 0 0 0 1 4.75v3.5C1 9.216 1.784 10 2.75 10h6.5A1.75 1.75 0 0 0 11 8.25v-3.5A1.75 1.75 0 0 0 9.25 3h-6.5Zm8 0A1.25 1.25 0 0 1 12 4.25v11.5A1.25 1.25 0 1 1 9.5 15V4.25A1.25 1.25 0 0 1 10.75 3ZM13 11.75c0-.966.784-1.75 1.75-1.75h2.5c.966 0 1.75.784 1.75 1.75v3.5c0 .966-.784 1.75-1.75 1.75h-2.5A1.75 1.75 0 0 1 13 15.25v-3.5Z" />
      </svg>
    );
  }

  if (kind === "inventory") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M2 6.5 10 2l8 4.5-8 4.5L2 6.5Zm0 3L10 14l8-4.5V13.5L10 18l-8-4.5V9.5Z" />
      </svg>
    );
  }

  if (kind === "blog") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M4 3.5A1.5 1.5 0 0 1 5.5 2h8A1.5 1.5 0 0 1 15 3.5v13a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 16.5v-13ZM6.5 5a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-6Zm0 3a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-6Zm0 3a.75.75 0 0 0 0 1.5H10a.75.75 0 0 0 0-1.5H6.5Z" />
      </svg>
    );
  }

  if (kind === "lead" || kind === "crm") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M10 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-6 13a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1a1 1 0 1 1-2 0v-1a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v1a1 1 0 1 1-2 0v-1Zm12-7h3a1 1 0 1 1 0 2h-3v3a1 1 0 1 1-2 0v-3h-3a1 1 0 1 1 0-2h3V5a1 1 0 1 1 2 0v3Z" />
      </svg>
    );
  }

  if (kind === "support") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M10 2a7 7 0 0 0-7 7v2a2 2 0 0 0 2 2h1.5A1.5 1.5 0 0 0 8 11.5v-2A1.5 1.5 0 0 0 6.5 8H5.05A5 5 0 0 1 15 9v5a2 2 0 0 1-2 2h-2.1a1.5 1.5 0 1 0 0 2H13a4 4 0 0 0 4-4V9a7 7 0 0 0-7-7Zm3.5 6A1.5 1.5 0 0 0 12 9.5v2a1.5 1.5 0 0 0 1.5 1.5H15a2 2 0 0 0 2-2V9a7.03 7.03 0 0 0-.05-.83H13.5Z" />
      </svg>
    );
  }

  if (kind === "orders" || kind === "reviews") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M4.5 3A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 15.5 6H11V3.5A1.5 1.5 0 0 0 9.5 2h-5ZM6 8.75A.75.75 0 0 1 6.75 8h6.5a.75.75 0 0 1 0 1.5h-6.5A.75.75 0 0 1 6 8.75Zm0 3A.75.75 0 0 1 6.75 11h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1-.75-.75Z" />
      </svg>
    );
  }

  if (kind === "seo") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M12.9 11.5a4.5 4.5 0 1 0-1.4 1.4l3.6 3.6a1 1 0 0 0 1.4-1.4l-3.6-3.6ZM9 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" />
      </svg>
    );
  }

  if (kind === "admin") {
    return (
      <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
        <path d="M10 2a2 2 0 0 1 2 2v.34a5.99 5.99 0 0 1 1.97 1.14l.3-.17a2 2 0 1 1 2 3.46l-.3.17c.02.2.03.4.03.61s-.01.41-.03.61l.3.17a2 2 0 1 1-2 3.46l-.3-.17A5.99 5.99 0 0 1 12 15.66V16a2 2 0 1 1-4 0v-.34a5.99 5.99 0 0 1-1.97-1.14l-.3.17a2 2 0 1 1-2-3.46l.3-.17A5.53 5.53 0 0 1 4 10c0-.21.01-.41.03-.61l-.3-.17a2 2 0 1 1 2-3.46l.3.17A5.99 5.99 0 0 1 8 4.34V4a2 2 0 0 1 2-2Zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={baseClass} aria-hidden="true">
      <path d="M4 4h12v12H4z" />
    </svg>
  );
}

function isLinkActive(pathname, href) {
  if (href === "/") {
    return pathname === "/";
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
  const [hasFollowUpOverdue, setHasFollowUpOverdue] = useState(false);

  const isLoginPage = pathname === "/login";
  const isTeamDiscussionPage = pathname?.startsWith("/modules/team-discussion");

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
        if (route.href === "/") {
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

  const canViewFollowUps = useMemo(
    () => isSuperAdmin || canUserViewPermission(adminPermissions, "crm.follow_ups"),
    [adminPermissions, isSuperAdmin],
  );

  useEffect(() => {
    if (isLoginPage) {
      return;
    }
    setOpenGroups((previous) => {
      const visibleGroupLabels = filteredNavItems.filter((item) => item.children).map((item) => item.label);
      const next = Object.fromEntries(visibleGroupLabels.map((label) => [label, false]));
      const activeGroupLabel = visibleGroupLabels.find((label) => navGroupDefaults[label]);
      if (activeGroupLabel) {
        next[activeGroupLabel] = true;
        return next;
      }
      const previouslyOpen = visibleGroupLabels.find((label) => previous[label]);
      if (previouslyOpen) {
        next[previouslyOpen] = true;
      }
      return next;
    });
  }, [filteredNavItems, isLoginPage, navGroupDefaults]);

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

  useEffect(() => {
    if (isLoginPage || !permissionsLoaded || !canViewFollowUps) {
      setHasFollowUpOverdue(false);
      return;
    }

    let ignore = false;
    (async () => {
      try {
        const response = await fetch("/api/admin/crm/follow-ups?view=overdue&limit=1", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.success || ignore) {
          if (!ignore) {
            setHasFollowUpOverdue(false);
          }
          return;
        }
        if (!ignore) {
          setHasFollowUpOverdue(Number(data?.summary?.overdue || 0) > 0);
        }
      } catch {
        if (!ignore) {
          setHasFollowUpOverdue(false);
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [canViewFollowUps, isLoginPage, pathname, permissionsLoaded]);

  async function handleLogout() {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const isSidebarOpen = mobileSidebarOpen || desktopSidebarOpen;
  const hideSidebarForRoute = isTeamDiscussionPage;

  if (isLoginPage) {
    return children;
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {!hideSidebarForRoute ? (
        <div
          className="fixed left-0 top-0 z-40 hidden h-screen w-5 lg:block"
          onMouseEnter={() => setDesktopSidebarOpen(true)}
        />
      ) : null}

      {!hideSidebarForRoute && mobileSidebarOpen ? (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
        />
      ) : null}

      {!hideSidebarForRoute ? (
        <aside
          onMouseEnter={() => setDesktopSidebarOpen(true)}
          onMouseLeave={() => setDesktopSidebarOpen(false)}
          className={`fixed left-0 top-0 z-50 flex h-screen w-[280px] flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-300 ${
            isSidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
        <div className="border-b border-slate-200 px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            <Image
              src={logoUrl}
              alt="LaptopEx"
              width={240}
              height={64}
              unoptimized
              className="h-12 w-full object-contain object-left"
            />
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Close menu"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M4.47 4.47a.75.75 0 0 1 1.06 0L10 8.94l4.47-4.47a.75.75 0 1 1 1.06 1.06L11.06 10l4.47 4.47a.75.75 0 1 1-1.06 1.06L10 11.06l-4.47 4.47a.75.75 0 0 1-1.06-1.06L8.94 10 4.47 5.53a.75.75 0 0 1 0-1.06Z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          {filteredNavItems.map((item, itemIndex) => {
            const iconKind = MAIN_MENU_ICON_KIND[item.label] || "default";
            const isEven = itemIndex % 2 === 0;
            const sectionClass = isEven ? "border-sky-200/80 bg-sky-50/70" : "border-emerald-200/80 bg-emerald-50/70";
            const headerHoverClass = isEven ? "hover:bg-sky-100/80" : "hover:bg-emerald-100/80";

            if (!item.children) {
              const active = item.label === "Team Discussion" || isLinkActive(pathname, item.href);
              return (
                <div key={item.href} className={`rounded-xl border p-1 ${sectionClass}`}>
                  <Link
                    href={item.href}
                    target={item.label === "Team Discussion" ? "_blank" : undefined}
                    rel={item.label === "Team Discussion" ? "noopener noreferrer" : undefined}
                    onClick={() => setMobileSidebarOpen(false)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition ${
                      active
                        ? "bg-slate-900 font-medium text-white shadow-sm"
                        : `text-slate-700 ${headerHoverClass} hover:text-slate-900`
                    }`}
                  >
                    <MenuIcon kind={iconKind} />
                    <span>{item.label}</span>
                  </Link>
                </div>
              );
            }

            const parentActive = item.children.some((child) => isLinkActive(pathname, child.href));
            const expanded = Boolean(openGroups[item.label]);
            return (
              <div key={item.label} className={`rounded-xl border ${sectionClass}`}>
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((previous) => {
                      const nextExpanded = !previous[item.label];
                      const next = {};
                      filteredNavItems.forEach((entry) => {
                        if (entry.children) {
                          next[entry.label] = false;
                        }
                      });
                      next[item.label] = nextExpanded;
                      return next;
                    })
                  }
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    parentActive ? "text-slate-900" : `text-slate-700 ${headerHoverClass} hover:text-slate-900`
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <MenuIcon kind={iconKind} />
                    <span>{item.label}</span>
                  </span>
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
                      const isFollowUpsItem = child.href === "/crm/follow-ups";
                      const followUpsAlert = isFollowUpsItem && hasFollowUpOverdue;
                      return (
                        <Link
                          key={`${child.href}:${child.label}`}
                          href={child.href}
                          onClick={() => setMobileSidebarOpen(false)}
                          className={`block rounded-lg px-3 py-2 text-sm transition ${
                            childActive
                              ? followUpsAlert
                                ? "bg-rose-600 font-medium text-white shadow-sm"
                                : "bg-slate-900 font-medium text-white shadow-sm"
                              : followUpsAlert
                                ? "bg-rose-50 font-medium text-rose-700 hover:bg-rose-100"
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
      ) : null}

      <div
        className={`mx-auto flex min-h-screen w-full max-w-[1440px] flex-col ${
          isTeamDiscussionPage ? "px-0 py-0" : "px-3 py-3 sm:px-4"
        }`}
      >
        {isTeamDiscussionPage ? null : (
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
        )}

        <main className={`min-w-0 flex-1 ${isTeamDiscussionPage ? "pt-0" : "pt-3 sm:pt-5 lg:pt-4"}`}>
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
