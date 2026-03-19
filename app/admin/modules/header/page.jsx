"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

function createClientId(prefix = "item") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toEditableMenu(menu) {
  if (!Array.isArray(menu)) {
    return [];
  }

  return menu.map((item) => ({
    id: createClientId("menu"),
    label: item?.label || "",
    href: item?.href || "",
    items: Array.isArray(item?.items)
      ? item.items.map((child) => ({
          id: createClientId("child"),
          label: child?.label || "",
          href: child?.href || "",
        }))
      : [],
  }));
}

function toPayloadMenu(menu) {
  return menu.map((item) => ({
    label: item.label,
    href: item.href,
    items: item.items.map((child) => ({
      label: child.label,
      href: child.href,
    })),
  }));
}

const INITIAL_FORM = {
  logoUrl: "",
  faviconUrl: "",
  cartHref: "/checkout",
  accountHref: "/customer-dashboard",
  menu: [],
};

export default function AdminHeaderModulePage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const hasMenuItems = useMemo(() => form.menu.length > 0, [form.menu.length]);

  async function loadSettings() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/settings/header", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to load header settings.");
        return;
      }

      const settings = data?.settings || {};
      setForm({
        logoUrl: settings.logoUrl || "",
        faviconUrl: settings.faviconUrl || "",
        cartHref: settings.cartHref || "/checkout",
        accountHref: settings.accountHref || "/customer-dashboard",
        menu: toEditableMenu(settings.menu),
      });
    } catch {
      setError("Failed to load header settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  function updateMenuItem(itemId, key, value) {
    setForm((previous) => ({
      ...previous,
      menu: previous.menu.map((item) => (item.id === itemId ? { ...item, [key]: value } : item)),
    }));
  }

  function addMenuItem() {
    setForm((previous) => ({
      ...previous,
      menu: [
        ...previous.menu,
        { id: createClientId("menu"), label: "", href: "", items: [] },
      ],
    }));
  }

  function removeMenuItem(itemId) {
    setForm((previous) => ({
      ...previous,
      menu: previous.menu.filter((item) => item.id !== itemId),
    }));
  }

  function addMenuChild(itemId) {
    setForm((previous) => ({
      ...previous,
      menu: previous.menu.map((item) =>
        item.id === itemId
          ? {
              ...item,
              items: [...item.items, { id: createClientId("child"), label: "", href: "" }],
            }
          : item,
      ),
    }));
  }

  function updateMenuChild(itemId, childId, key, value) {
    setForm((previous) => ({
      ...previous,
      menu: previous.menu.map((item) =>
        item.id === itemId
          ? {
              ...item,
              items: item.items.map((child) =>
                child.id === childId ? { ...child, [key]: value } : child,
              ),
            }
          : item,
      ),
    }));
  }

  function removeMenuChild(itemId, childId) {
    setForm((previous) => ({
      ...previous,
      menu: previous.menu.map((item) =>
        item.id === itemId
          ? { ...item, items: item.items.filter((child) => child.id !== childId) }
          : item,
      ),
    }));
  }

  async function handleLogoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingLogo(true);
    setError("");
    setSuccessMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "branding");

      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success || !data?.file?.url) {
        setError(data?.message || "Failed to upload logo.");
        return;
      }

      setForm((previous) => ({ ...previous, logoUrl: data.file.url }));
    } catch {
      setError("Failed to upload logo.");
    } finally {
      setUploadingLogo(false);
      event.target.value = "";
    }
  }

  async function handleFaviconUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingFavicon(true);
    setError("");
    setSuccessMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "branding");

      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success || !data?.file?.url) {
        setError(data?.message || "Failed to upload favicon.");
        return;
      }

      setForm((previous) => ({ ...previous, faviconUrl: data.file.url }));
    } catch {
      setError("Failed to upload favicon.");
    } finally {
      setUploadingFavicon(false);
      event.target.value = "";
    }
  }

  function validateForm() {
    if (!form.logoUrl.trim()) {
      return "Logo URL is required.";
    }

    if (form.menu.length === 0) {
      return "Add at least one menu item.";
    }

    for (const item of form.menu) {
      if (!item.label.trim()) {
        return "Each menu item must have a label.";
      }

      if (!item.href.trim() && item.items.length === 0) {
        return `Menu item "${item.label}" requires a link or submenu items.`;
      }

      for (const child of item.items) {
        if (!child.label.trim() || !child.href.trim()) {
          return `All submenu entries under "${item.label}" require label and link.`;
        }
      }
    }

    return "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/settings/header", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logoUrl: form.logoUrl,
          faviconUrl: form.faviconUrl,
          cartHref: form.cartHref,
          accountHref: form.accountHref,
          menu: toPayloadMenu(form.menu),
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to save header settings.");
        return;
      }

      const settings = data?.settings || {};
      setForm({
        logoUrl: settings.logoUrl || form.logoUrl,
        faviconUrl: settings.faviconUrl || form.faviconUrl,
        cartHref: settings.cartHref || form.cartHref,
        accountHref: settings.accountHref || form.accountHref,
        menu: toEditableMenu(settings.menu),
      });
      setSuccessMessage("Header settings updated successfully.");
    } catch {
      setError("Failed to save header settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Header</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage website logo and navigation menu for all public pages.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading header settings...
        </div>
      ) : null}

      {!loading ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Logo URL</label>
              <input
                type="text"
                value={form.logoUrl}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, logoUrl: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                placeholder="https://..."
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Upload Logo</label>
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                disabled={uploadingLogo}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                {uploadingLogo ? "Uploading logo..." : "Upload image and URL will auto-fill."}
              </p>
            </div>
          </div>

          {form.logoUrl ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Preview</p>
              <Image
                src={form.logoUrl}
                alt="Header logo preview"
                width={200}
                height={40}
                unoptimized
                className="mt-2 h-10 w-auto object-contain"
              />
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Favicon URL</label>
              <input
                type="text"
                value={form.faviconUrl}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, faviconUrl: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                placeholder="https://..."
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Upload Favicon</label>
              <input
                type="file"
                accept="image/x-icon,image/png,image/webp,image/svg+xml,image/*"
                onChange={handleFaviconUpload}
                disabled={uploadingFavicon}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                {uploadingFavicon ? "Uploading favicon..." : "Upload favicon and URL will auto-fill."}
              </p>
            </div>
          </div>

          {form.faviconUrl ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Favicon Preview</p>
              <Image
                src={form.faviconUrl}
                alt="Header favicon preview"
                width={40}
                height={40}
                unoptimized
                className="mt-2 h-10 w-10 rounded-md object-contain"
              />
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Cart Icon Link</label>
              <input
                type="text"
                value={form.cartHref}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, cartHref: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                placeholder="/checkout"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                User Icon Link
              </label>
              <input
                type="text"
                value={form.accountHref}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, accountHref: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                placeholder="/customer-dashboard"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Header Menu</h2>
              <button
                type="button"
                onClick={addMenuItem}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Menu Item
              </button>
            </div>

            {!hasMenuItems ? (
              <p className="text-sm text-slate-600">No menu items added yet.</p>
            ) : (
              <div className="space-y-4">
                {form.menu.map((item, itemIndex) => (
                  <div key={item.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(event) =>
                          updateMenuItem(item.id, "label", event.target.value)
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        placeholder={`Menu ${itemIndex + 1} label`}
                      />
                      <input
                        type="text"
                        value={item.href}
                        onChange={(event) => updateMenuItem(item.id, "href", event.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        placeholder="/menu-link"
                      />
                      <button
                        type="button"
                        onClick={() => removeMenuItem(item.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Sub Menu
                        </p>
                        <button
                          type="button"
                          onClick={() => addMenuChild(item.id)}
                          className="rounded-md bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-300"
                        >
                          Add Child
                        </button>
                      </div>

                      <div className="space-y-2">
                        {item.items.length === 0 ? (
                          <p className="text-xs text-slate-500">No child menu items.</p>
                        ) : (
                          item.items.map((child) => (
                            <div
                              key={child.id}
                              className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
                            >
                              <input
                                type="text"
                                value={child.label}
                                onChange={(event) =>
                                  updateMenuChild(item.id, child.id, "label", event.target.value)
                                }
                                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                                placeholder="Child label"
                              />
                              <input
                                type="text"
                                value={child.href}
                                onChange={(event) =>
                                  updateMenuChild(item.id, child.id, "href", event.target.value)
                                }
                                className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                                placeholder="/child-link"
                              />
                              <button
                                type="button"
                                onClick={() => removeMenuChild(item.id, child.id)}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                Remove
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          ) : null}

          {successMessage ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {successMessage}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Header Settings"}
          </button>
        </form>
      ) : null}
    </section>
  );
}
