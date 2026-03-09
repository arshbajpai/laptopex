"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import SearchInputPanel from "@/components/public/search/SearchInputPanel";
import { DEFAULT_TRENDING_SEARCHES } from "@/config/search-defaults";
import {
  DEFAULT_HEADER_SETTINGS,
  DEFAULT_HEADER_LOGO_URL,
} from "@/config/header-settings-defaults";
import { getCartCount, getCartUpdatedEventName } from "@/utils/cartClient";
import AuthModal from "@/components/public/auth/AuthModal";
import {
  ensureLocationCookies,
  getLocationUpdatedEventName,
  readLocationFromCookies,
  requestAndPersistGpsLocation,
} from "@/utils/locationClient";
import {
  fetchCurrentCustomer,
  getCustomerAuthRequiredEventName,
  getCustomerAuthUpdatedEventName,
  dispatchCustomerAuthUpdated,
} from "@/utils/customerAuthClient";

function normalizeMenuItems(menu) {
  if (!Array.isArray(menu)) {
    return [];
  }

  return menu
    .map((item) => {
      const label = typeof item?.label === "string" ? item.label.trim() : "";
      const href = typeof item?.href === "string" ? item.href.trim() : "";
      const items = Array.isArray(item?.items)
        ? item.items
            .map((child) => ({
              label: typeof child?.label === "string" ? child.label.trim() : "",
              href: typeof child?.href === "string" ? child.href.trim() : "",
            }))
            .filter((child) => child.label && child.href)
        : [];

      if (!label) {
        return null;
      }

      if (!href && items.length === 0) {
        return null;
      }

      return {
        label,
        href: href || "#",
        items,
      };
    })
    .filter(Boolean);
}

function normalizeHeaderSettings(payload) {
  const source = payload?.settings || payload || {};
  const menu = normalizeMenuItems(source.menu);
  const logoUrl =
    typeof source.logoUrl === "string" && source.logoUrl.trim()
      ? source.logoUrl.trim()
      : DEFAULT_HEADER_LOGO_URL;
  const cartHref =
    typeof source.cartHref === "string" && source.cartHref.trim()
      ? source.cartHref.trim()
      : DEFAULT_HEADER_SETTINGS.cartHref;
  const accountHref =
    typeof source.accountHref === "string" && source.accountHref.trim()
      ? source.accountHref.trim()
      : DEFAULT_HEADER_SETTINGS.accountHref;

  return {
    logoUrl,
    cartHref: cartHref === "/store" || cartHref === "/cart" ? "/checkout" : cartHref,
    accountHref,
    menu: menu.length > 0 ? menu : DEFAULT_HEADER_SETTINGS.menu,
  };
}

function MenuDropdown({ menu }) {
  const hasChildren = Array.isArray(menu.items) && menu.items.length > 0;

  if (!hasChildren) {
    return (
      <Link
        href={menu.href || "#"}
        className="inline-flex h-10 items-center px-2.5 text-[15px] font-normal text-white transition hover:text-slate-300"
      >
        {menu.label}
      </Link>
    );
  }

  return (
    <div className="group relative hidden lg:block">
      <Link
        href={menu.href || "#"}
        className="inline-flex h-10 items-center px-2.5 text-[15px] font-normal text-white transition hover:text-slate-300"
      >
        {menu.label}
      </Link>
      <div className="invisible absolute left-0 top-full z-20 mt-1 w-64 border border-slate-700 bg-[#111111] p-2 opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:opacity-100">
        {menu.items.map((item) => (
          <Link
            key={`${item.label}-${item.href}`}
            href={item.href}
            className="block px-3 py-2 text-sm text-white transition hover:bg-slate-800"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function firstName(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "User";
  }
  return text.split(/\s+/)[0] || "User";
}

export default function WebsiteHeader() {
  const [visible, setVisible] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({});
  const [headerSettings, setHeaderSettings] = useState(DEFAULT_HEADER_SETTINGS);
  const [cartCount, setCartCount] = useState(0);
  const [deliveryLocation, setDeliveryLocation] = useState(null);
  const [updatingLocation, setUpdatingLocation] = useState(false);
  const [customerUser, setCustomerUser] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState("login");
  const [authIntent, setAuthIntent] = useState("");
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const lastScrollY = useRef(0);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    function handleScroll() {
      const currentY = window.scrollY;

      if (currentY <= 8) {
        setVisible(true);
        lastScrollY.current = currentY;
        return;
      }

      const delta = currentY - lastScrollY.current;
      if (delta > 6) {
        setVisible(false);
      } else if (delta < -6) {
        setVisible(true);
      }

      lastScrollY.current = currentY;
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    function syncCartCount(event) {
      if (event?.detail?.count !== undefined) {
        setCartCount(Number(event.detail.count) || 0);
        return;
      }
      setCartCount(getCartCount());
    }

    syncCartCount();
    window.addEventListener(getCartUpdatedEventName(), syncCartCount);
    window.addEventListener("storage", syncCartCount);

    return () => {
      window.removeEventListener(getCartUpdatedEventName(), syncCartCount);
      window.removeEventListener("storage", syncCartCount);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen && !mobileSearchOpen) {
      document.body.style.overflow = "";
      return;
    }

    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen, mobileSearchOpen]);

  useEffect(() => {
    let isMounted = true;

    async function loadHeaderSettings() {
      try {
        const response = await fetch("/api/settings/header", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !isMounted) {
          return;
        }

        setHeaderSettings(normalizeHeaderSettings(data));
      } catch {
        if (!isMounted) {
          return;
        }

        setHeaderSettings(DEFAULT_HEADER_SETTINGS);
      }
    }

    loadHeaderSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    function syncLocationFromCookies() {
      if (cancelled) {
        return;
      }
      setDeliveryLocation(readLocationFromCookies());
    }

    async function bootstrapLocation() {
      syncLocationFromCookies();
      if (readLocationFromCookies()) {
        return;
      }

      setUpdatingLocation(true);
      try {
        const resolved = await ensureLocationCookies();
        if (!cancelled && resolved) {
          setDeliveryLocation(resolved);
        }
      } finally {
        if (!cancelled) {
          setUpdatingLocation(false);
        }
      }
    }

    bootstrapLocation();
    window.addEventListener(getLocationUpdatedEventName(), syncLocationFromCookies);

    return () => {
      cancelled = true;
      window.removeEventListener(getLocationUpdatedEventName(), syncLocationFromCookies);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function syncCustomer() {
      const session = await fetchCurrentCustomer();
      if (cancelled) {
        return;
      }
      setCustomerUser(session.authenticated ? session.user : null);
    }

    function onAuthRequired(event) {
      const nextMode =
        typeof event?.detail?.mode === "string" && event.detail.mode.trim()
          ? event.detail.mode.trim()
          : "login";
      const nextIntent =
        typeof event?.detail?.intent === "string" ? event.detail.intent : "";

      setAuthModalMode(nextMode);
      setAuthIntent(nextIntent);
      setAuthModalOpen(true);
      setAccountDropdownOpen(false);
    }

    function onAuthUpdated(event) {
      const detail = event?.detail || {};
      if (detail.authenticated) {
        setCustomerUser(detail.user || null);
        return;
      }
      syncCustomer();
    }

    syncCustomer();
    window.addEventListener(getCustomerAuthRequiredEventName(), onAuthRequired);
    window.addEventListener(getCustomerAuthUpdatedEventName(), onAuthUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener(getCustomerAuthRequiredEventName(), onAuthRequired);
      window.removeEventListener(getCustomerAuthUpdatedEventName(), onAuthUpdated);
    };
  }, []);

  useEffect(() => {
    function onOutsideClick(event) {
      if (!accountMenuRef.current || accountMenuRef.current.contains(event.target)) {
        return;
      }
      setAccountDropdownOpen(false);
    }

    window.addEventListener("mousedown", onOutsideClick);
    return () => window.removeEventListener("mousedown", onOutsideClick);
  }, []);

  async function changeLocation() {
    if (updatingLocation) {
      return;
    }

    setUpdatingLocation(true);
    try {
      const result = await requestAndPersistGpsLocation({ fallbackToIp: false });
      if (result?.location) {
        setDeliveryLocation(result.location);
      }
    } finally {
      setUpdatingLocation(false);
    }
  }

  async function logoutCustomer() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
      });
    } catch {
      // Ignore network failure and clear local UI state.
    } finally {
      setCustomerUser(null);
      setAccountDropdownOpen(false);
      dispatchCustomerAuthUpdated({
        authenticated: false,
        user: null,
      });
    }
  }

  function openAuthModal(nextMode = "login", nextIntent = "") {
    setAuthModalMode(nextMode);
    setAuthIntent(nextIntent);
    setAuthModalOpen(true);
    setAccountDropdownOpen(false);
  }

  function onAccountAction() {
    if (customerUser) {
      setAccountDropdownOpen((previous) => !previous);
      return;
    }
    openAuthModal("login");
  }

  function toggleGroup(groupKey) {
    setOpenGroups((previous) => ({
      ...previous,
      [groupKey]: !previous[groupKey],
    }));
  }

  function closeMobileMenu() {
    setMobileOpen(false);
    setAccountDropdownOpen(false);
  }

  function closeMobileSearch() {
    setMobileSearchOpen(false);
  }

  return (
    <>
      <header
        className={`fixed left-0 right-0 top-0 z-40 border-b border-slate-800 bg-black font-['Lato',sans-serif] transition-transform duration-300 ${
          visible ? "translate-y-0" : "-translate-y-full"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-full items-center justify-between gap-3 px-[15px] md:px-[30px]">
          <button
            type="button"
            aria-label="Toggle Menu"
            className="text-white lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <span className="text-sm font-semibold tracking-wide">MENU</span>
          </button>

          <Link href="/" className="shrink-0">
            <Image
              src={headerSettings.logoUrl || DEFAULT_HEADER_LOGO_URL}
              alt="LaptopEx"
              width={180}
              height={32}
              unoptimized
              priority
              className="h-6 w-auto"
            />
          </Link>

          <nav className="hidden items-center gap-2 lg:flex">
            {headerSettings.menu.map((menu, index) => (
              <MenuDropdown key={`${menu.label}-${index}`} menu={menu} />
            ))}
            <Link
              href="/search"
              aria-label="Search"
              title="Search"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/30 text-[16px] text-white transition hover:bg-white hover:text-black"
            >
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            </Link>
          </nav>

          <div className="flex items-center gap-4 text-white">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-label="Search"
              title="Search"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-[16px] text-white transition hover:bg-white hover:text-black lg:hidden"
            >
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            </button>
            <Link
              href={headerSettings.cartHref || DEFAULT_HEADER_SETTINGS.cartHref}
              aria-label="Cart"
              title="Cart"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-[16px] text-white transition hover:bg-white hover:text-black"
            >
              <i className="fa-solid fa-cart-shopping" aria-hidden="true" />
              {cartCount > 0 ? (
                <span className="absolute -right-1.5 -top-1.5 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#f5a623] px-1 text-[11px] font-bold leading-none text-black">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              ) : null}
            </Link>
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={onAccountAction}
                aria-label={customerUser ? "Account menu" : "Login"}
                title={customerUser ? "Account menu" : "Login"}
                className={`inline-flex items-center justify-center rounded-full border border-white/30 text-white transition hover:bg-white hover:text-black ${
                  customerUser ? "h-9 px-3 text-xs font-semibold" : "h-9 w-9 text-[16px]"
                }`}
              >
                {customerUser ? `Hello, ${firstName(customerUser.name)}` : <i className="fa-regular fa-user" aria-hidden="true" />}
              </button>

              {customerUser && accountDropdownOpen ? (
                <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_20px_40px_rgba(15,23,42,0.18)]">
                  <Link
                    href="/my-orders"
                    onClick={() => setAccountDropdownOpen(false)}
                    className="block px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    My Orders
                  </Link>
                  <Link
                    href="/my-account"
                    onClick={() => setAccountDropdownOpen(false)}
                    className="block px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    My Account
                  </Link>
                  <Link
                    href="/warranty"
                    onClick={() => setAccountDropdownOpen(false)}
                    className="block px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    Warranty
                  </Link>
                  <Link
                    href="/support"
                    onClick={() => setAccountDropdownOpen(false)}
                    className="block px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    Support
                  </Link>
                  <button
                    type="button"
                    onClick={logoutCustomer}
                    className="block w-full border-t border-slate-200 px-4 py-2.5 text-left text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
                  >
                    Logout
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        {deliveryLocation ? (
          <div className="border-t border-slate-800 bg-[#0a0a0a]">
            <div className="mx-auto flex min-h-8 max-w-full items-center justify-between gap-2 px-[15px] py-1 text-[11px] text-slate-300 md:px-[30px]">
              <p className="truncate">
                Delivering to{" "}
                <span className="font-semibold text-white">
                  {deliveryLocation.city} - {deliveryLocation.pincode}
                </span>
              </p>
              <button
                type="button"
                onClick={changeLocation}
                disabled={updatingLocation}
                className="shrink-0 rounded border border-slate-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-100 transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {updatingLocation ? "Updating..." : "Change Location"}
              </button>
            </div>
          </div>
        ) : null}
      </header>

      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-50 bg-black/60 transition-opacity lg:hidden ${
          mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={closeMobileMenu}
      >
        <aside
          className={`h-full w-[86%] max-w-[360px] border-r border-slate-700 bg-black p-5 text-white transition-transform duration-300 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between">
            <Image
              src={headerSettings.logoUrl || DEFAULT_HEADER_LOGO_URL}
              alt="LaptopEx"
              width={180}
              height={32}
              unoptimized
              className="h-6 w-auto"
            />
            <button
              type="button"
              className="text-sm font-semibold tracking-wide text-white"
              onClick={closeMobileMenu}
            >
              CLOSE
            </button>
          </div>

          <nav className="mt-3 space-y-2">
            {headerSettings.menu.map((menu, index) => {
              const groupKey = `${menu.label}-${index}`;
              const hasChildren = Array.isArray(menu.items) && menu.items.length > 0;
              if (!hasChildren) {
                return (
                  <Link
                    key={groupKey}
                    href={menu.href || "#"}
                    onClick={closeMobileMenu}
                    className="block rounded-md px-2 py-2 text-[15px] text-white hover:bg-slate-900"
                  >
                    {menu.label}
                  </Link>
                );
              }

              return (
                <div key={groupKey} className="rounded-md border border-slate-800">
                  <button
                    type="button"
                    onClick={() => toggleGroup(groupKey)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-[15px] text-white"
                  >
                    <span>{menu.label}</span>
                    <span>{openGroups[groupKey] ? "-" : "+"}</span>
                  </button>

                  {openGroups[groupKey] ? (
                    <div className="border-t border-slate-800 bg-[#111111] py-1">
                      <Link
                        href={menu.href || "#"}
                        onClick={closeMobileMenu}
                        className="block px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
                      >
                        {menu.label}
                      </Link>
                      {menu.items.map((item) => (
                        <Link
                          key={`${item.label}-${item.href}`}
                          href={item.href}
                          onClick={closeMobileMenu}
                          className="block px-3 py-2 text-sm text-slate-100 hover:bg-slate-800"
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <div className="mt-6 flex items-center gap-3 border-t border-slate-800 pt-4 text-sm text-slate-200">
            <Link
              href={headerSettings.cartHref || DEFAULT_HEADER_SETTINGS.cartHref}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-white transition hover:bg-white hover:text-black"
              aria-label="Cart"
            >
              <i className="fa-solid fa-cart-shopping" aria-hidden="true" />
              {cartCount > 0 ? (
                <span className="absolute -right-1.5 -top-1.5 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#f5a623] px-1 text-[11px] font-bold leading-none text-black">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              ) : null}
            </Link>
            {customerUser ? (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/my-orders"
                  onClick={closeMobileMenu}
                  className="rounded-full border border-slate-700 px-3 py-1 text-xs font-semibold text-slate-100 transition hover:bg-slate-900"
                >
                  My Orders
                </Link>
                <Link
                  href="/my-account"
                  onClick={closeMobileMenu}
                  className="rounded-full border border-slate-700 px-3 py-1 text-xs font-semibold text-slate-100 transition hover:bg-slate-900"
                >
                  {firstName(customerUser.name)}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    logoutCustomer();
                  }}
                  className="rounded-full border border-rose-400/50 px-3 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-900/20"
                >
                  Logout
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  openAuthModal("login");
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-white transition hover:bg-white hover:text-black"
                aria-label="Login"
              >
                <i className="fa-regular fa-user" aria-hidden="true" />
              </button>
            )}
          </div>
        </aside>
      </div>

      <div
        aria-hidden={!mobileSearchOpen}
        className={`fixed inset-0 z-[70] bg-white transition-transform duration-300 lg:hidden ${
          mobileSearchOpen ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <p className="text-base font-semibold text-slate-900">Search LaptopEx</p>
          <button
            type="button"
            onClick={closeMobileSearch}
            className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700"
          >
            Close
          </button>
        </div>

        <div className="space-y-4 px-4 py-4">
          <SearchInputPanel
            initialQuery=""
            autoFocus={mobileSearchOpen}
            mode="overlay"
            trendingSearches={DEFAULT_TRENDING_SEARCHES}
            onSubmitted={() => {
              closeMobileSearch();
              closeMobileMenu();
            }}
          />
        </div>
      </div>

      <AuthModal
        open={authModalOpen}
        mode={authModalMode}
        intent={authIntent}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthIntent("");
        }}
        onModeChange={(nextMode) => setAuthModalMode(nextMode)}
        onAuthenticated={({ user }) => {
          setCustomerUser(user || null);
          setAuthModalOpen(false);
          setAuthIntent("");
        }}
      />
    </>
  );
}
