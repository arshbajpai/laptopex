"use client";

import { useEffect, useMemo, useState } from "react";

function createClientId(prefix = "item") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toEditableOfficeBlocks(officeBlocks) {
  if (!Array.isArray(officeBlocks)) {
    return [];
  }

  return officeBlocks.map((office) => ({
    id: createClientId("office"),
    title: office?.title || "",
    address: office?.address || "",
    mapLink: office?.mapLink || "",
  }));
}

function toEditableColumns(columns) {
  if (!Array.isArray(columns)) {
    return [];
  }

  return columns.map((column) => ({
    id: createClientId("column"),
    title: column?.title || "",
    links: Array.isArray(column?.links)
      ? column.links.map((link) => ({
          id: createClientId("link"),
          label: link?.label || "",
          href: link?.href || "",
        }))
      : [],
  }));
}

function toEditablePolicyLinks(policyLinks) {
  if (!Array.isArray(policyLinks)) {
    return [];
  }

  return policyLinks.map((link) => ({
    id: createClientId("policy"),
    label: link?.label || "",
    href: link?.href || "",
  }));
}

function toPayloadColumns(columns) {
  return columns.map((column) => ({
    title: column.title,
    links: column.links.map((link) => ({
      label: link.label,
      href: link.href,
    })),
  }));
}

function toPayloadOffices(offices) {
  return offices.map((office) => ({
    title: office.title,
    address: office.address,
    mapLink: office.mapLink,
  }));
}

function toPayloadPolicyLinks(policyLinks) {
  return policyLinks.map((link) => ({
    label: link.label,
    href: link.href,
  }));
}

const INITIAL_FORM = {
  logoUrl: "",
  backgroundImage: "",
  officeBlocks: [],
  registeredOfficeLabel: "Reg Office",
  registeredOfficeText: "",
  columns: [],
  supportTitle: "Contact Support",
  supportEmail: "",
  supportPhone: "",
  legalDescription: "",
  gstLabel: "GST Number",
  gstNumber: "",
  policyPrefix: "By using our services, you agree to our",
  policyLinks: [],
  policySuffix: ".",
  copyrightText: "",
};

export default function AdminFooterModulePage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const hasOfficeBlocks = useMemo(() => form.officeBlocks.length > 0, [form.officeBlocks.length]);
  const hasColumns = useMemo(() => form.columns.length > 0, [form.columns.length]);

  async function loadSettings() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/settings/footer", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to load footer settings.");
        return;
      }

      const settings = data?.settings || {};
      setForm({
        logoUrl: settings.logoUrl || "",
        backgroundImage: settings.backgroundImage || "",
        officeBlocks: toEditableOfficeBlocks(settings.officeBlocks),
        registeredOfficeLabel: settings.registeredOfficeLabel || "Reg Office",
        registeredOfficeText: settings.registeredOfficeText || "",
        columns: toEditableColumns(settings.columns),
        supportTitle: settings.supportTitle || "Contact Support",
        supportEmail: settings.supportEmail || "",
        supportPhone: settings.supportPhone || "",
        legalDescription: settings.legalDescription || "",
        gstLabel: settings.gstLabel || "GST Number",
        gstNumber: settings.gstNumber || "",
        policyPrefix: settings.policyPrefix || "By using our services, you agree to our",
        policyLinks: toEditablePolicyLinks(settings.policyLinks),
        policySuffix: settings.policySuffix || ".",
        copyrightText: settings.copyrightText || "",
      });
    } catch {
      setError("Failed to load footer settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function uploadImage(file, folder = "branding") {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const response = await fetch("/api/admin/uploads", {
      method: "POST",
      body: formData,
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data?.success || !data?.file?.url) {
      return { error: data?.message || "Failed to upload image." };
    }

    return { url: data.file.url };
  }

  async function handleLogoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingLogo(true);
    setError("");
    setSuccessMessage("");

    const result = await uploadImage(file);
    if (result.error) {
      setError(result.error);
    } else {
      setForm((previous) => ({ ...previous, logoUrl: result.url }));
    }

    setUploadingLogo(false);
    event.target.value = "";
  }

  async function handleBackgroundUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploadingBackground(true);
    setError("");
    setSuccessMessage("");

    const result = await uploadImage(file);
    if (result.error) {
      setError(result.error);
    } else {
      setForm((previous) => ({ ...previous, backgroundImage: result.url }));
    }

    setUploadingBackground(false);
    event.target.value = "";
  }

  function updateOfficeBlock(officeId, key, value) {
    setForm((previous) => ({
      ...previous,
      officeBlocks: previous.officeBlocks.map((office) =>
        office.id === officeId ? { ...office, [key]: value } : office,
      ),
    }));
  }

  function addOfficeBlock() {
    setForm((previous) => ({
      ...previous,
      officeBlocks: [
        ...previous.officeBlocks,
        { id: createClientId("office"), title: "", address: "", mapLink: "" },
      ],
    }));
  }

  function removeOfficeBlock(officeId) {
    setForm((previous) => ({
      ...previous,
      officeBlocks: previous.officeBlocks.filter((office) => office.id !== officeId),
    }));
  }

  function addColumn() {
    setForm((previous) => ({
      ...previous,
      columns: [...previous.columns, { id: createClientId("column"), title: "", links: [] }],
    }));
  }

  function updateColumn(columnId, key, value) {
    setForm((previous) => ({
      ...previous,
      columns: previous.columns.map((column) =>
        column.id === columnId ? { ...column, [key]: value } : column,
      ),
    }));
  }

  function removeColumn(columnId) {
    setForm((previous) => ({
      ...previous,
      columns: previous.columns.filter((column) => column.id !== columnId),
    }));
  }

  function addColumnLink(columnId) {
    setForm((previous) => ({
      ...previous,
      columns: previous.columns.map((column) =>
        column.id === columnId
          ? {
              ...column,
              links: [...column.links, { id: createClientId("link"), label: "", href: "" }],
            }
          : column,
      ),
    }));
  }

  function updateColumnLink(columnId, linkId, key, value) {
    setForm((previous) => ({
      ...previous,
      columns: previous.columns.map((column) =>
        column.id === columnId
          ? {
              ...column,
              links: column.links.map((link) =>
                link.id === linkId ? { ...link, [key]: value } : link,
              ),
            }
          : column,
      ),
    }));
  }

  function removeColumnLink(columnId, linkId) {
    setForm((previous) => ({
      ...previous,
      columns: previous.columns.map((column) =>
        column.id === columnId
          ? { ...column, links: column.links.filter((link) => link.id !== linkId) }
          : column,
      ),
    }));
  }

  function addPolicyLink() {
    setForm((previous) => ({
      ...previous,
      policyLinks: [...previous.policyLinks, { id: createClientId("policy"), label: "", href: "" }],
    }));
  }

  function updatePolicyLink(policyId, key, value) {
    setForm((previous) => ({
      ...previous,
      policyLinks: previous.policyLinks.map((link) =>
        link.id === policyId ? { ...link, [key]: value } : link,
      ),
    }));
  }

  function removePolicyLink(policyId) {
    setForm((previous) => ({
      ...previous,
      policyLinks: previous.policyLinks.filter((link) => link.id !== policyId),
    }));
  }

  function validateForm() {
    if (!form.logoUrl.trim()) {
      return "Footer logo URL is required.";
    }

    if (form.officeBlocks.length === 0) {
      return "Add at least one office block.";
    }

    for (const office of form.officeBlocks) {
      if (!office.title.trim() || !office.address.trim()) {
        return "Each office block requires title and address.";
      }
    }

    if (form.columns.length === 0) {
      return "Add at least one footer column.";
    }

    for (const column of form.columns) {
      if (!column.title.trim()) {
        return "Each footer column requires a title.";
      }
      if (column.links.length === 0) {
        return `Column "${column.title || "Untitled"}" must include at least one link.`;
      }
      for (const link of column.links) {
        if (!link.label.trim() || !link.href.trim()) {
          return `All links under "${column.title || "Untitled"}" require label and href.`;
        }
      }
    }

    for (const link of form.policyLinks) {
      if (!link.label.trim() || !link.href.trim()) {
        return "All policy links require label and href.";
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
      const response = await fetch("/api/admin/settings/footer", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logoUrl: form.logoUrl,
          backgroundImage: form.backgroundImage,
          officeBlocks: toPayloadOffices(form.officeBlocks),
          registeredOfficeLabel: form.registeredOfficeLabel,
          registeredOfficeText: form.registeredOfficeText,
          columns: toPayloadColumns(form.columns),
          supportTitle: form.supportTitle,
          supportEmail: form.supportEmail,
          supportPhone: form.supportPhone,
          legalDescription: form.legalDescription,
          gstLabel: form.gstLabel,
          gstNumber: form.gstNumber,
          policyPrefix: form.policyPrefix,
          policyLinks: toPayloadPolicyLinks(form.policyLinks),
          policySuffix: form.policySuffix,
          copyrightText: form.copyrightText,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data?.message || "Failed to save footer settings.");
        return;
      }

      setSuccessMessage("Footer settings updated successfully.");
      await loadSettings();
    } catch {
      setError("Failed to save footer settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Footer</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage complete footer content including logo, office info, menu columns, and legal text.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading footer settings...
        </div>
      ) : null}

      {!loading ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Footer Logo URL</label>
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

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Footer Background Image URL
              </label>
              <input
                type="text"
                value={form.backgroundImage}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, backgroundImage: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                placeholder="https://..."
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Upload Background Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleBackgroundUpload}
                disabled={uploadingBackground}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">
                {uploadingBackground
                  ? "Uploading background..."
                  : "Upload image and URL will auto-fill."}
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Office Blocks</h2>
              <button
                type="button"
                onClick={addOfficeBlock}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Office
              </button>
            </div>

            {!hasOfficeBlocks ? (
              <p className="text-sm text-slate-600">No office blocks added.</p>
            ) : (
              <div className="space-y-3">
                {form.officeBlocks.map((office, index) => (
                  <div key={office.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                      <input
                        type="text"
                        value={office.title}
                        onChange={(event) =>
                          updateOfficeBlock(office.id, "title", event.target.value)
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        placeholder={`Office ${index + 1} title`}
                      />
                      <button
                        type="button"
                        onClick={() => removeOfficeBlock(office.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={office.address}
                      onChange={(event) =>
                        updateOfficeBlock(office.id, "address", event.target.value)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      placeholder="Office address"
                    />
                    <input
                      type="text"
                      value={office.mapLink}
                      onChange={(event) =>
                        updateOfficeBlock(office.id, "mapLink", event.target.value)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      placeholder="Google map link (optional)"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Registered Office Label
              </label>
              <input
                type="text"
                value={form.registeredOfficeLabel}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    registeredOfficeLabel: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Registered Office Text
              </label>
              <input
                type="text"
                value={form.registeredOfficeText}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    registeredOfficeText: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Footer Menu Columns</h2>
              <button
                type="button"
                onClick={addColumn}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add Column
              </button>
            </div>

            {!hasColumns ? (
              <p className="text-sm text-slate-600">No columns added.</p>
            ) : (
              <div className="space-y-4">
                {form.columns.map((column, columnIndex) => (
                  <div key={column.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                      <input
                        type="text"
                        value={column.title}
                        onChange={(event) => updateColumn(column.id, "title", event.target.value)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        placeholder={`Column ${columnIndex + 1} title`}
                      />
                      <button
                        type="button"
                        onClick={() => removeColumn(column.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                          Column Links
                        </p>
                        <button
                          type="button"
                          onClick={() => addColumnLink(column.id)}
                          className="rounded-md bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-300"
                        >
                          Add Link
                        </button>
                      </div>
                      <div className="space-y-2">
                        {column.links.map((link) => (
                          <div key={link.id} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                            <input
                              type="text"
                              value={link.label}
                              onChange={(event) =>
                                updateColumnLink(column.id, link.id, "label", event.target.value)
                              }
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              placeholder="Link label"
                            />
                            <input
                              type="text"
                              value={link.href}
                              onChange={(event) =>
                                updateColumnLink(column.id, link.id, "href", event.target.value)
                              }
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              placeholder="/link"
                            />
                            <button
                              type="button"
                              onClick={() => removeColumnLink(column.id, link.id)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Support Title</label>
              <input
                type="text"
                value={form.supportTitle}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, supportTitle: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Support Email</label>
              <input
                type="text"
                value={form.supportEmail}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, supportEmail: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Support Phone</label>
              <input
                type="text"
                value={form.supportPhone}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, supportPhone: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Legal Description</label>
            <textarea
              rows={3}
              value={form.legalDescription}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, legalDescription: event.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">GST Label</label>
              <input
                type="text"
                value={form.gstLabel}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, gstLabel: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">GST Number</label>
              <input
                type="text"
                value={form.gstNumber}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, gstNumber: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Policy Prefix</label>
                <input
                  type="text"
                  value={form.policyPrefix}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, policyPrefix: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Policy Suffix</label>
                <input
                  type="text"
                  value={form.policySuffix}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, policySuffix: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Policy Links</h3>
                <button
                  type="button"
                  onClick={addPolicyLink}
                  className="rounded-md bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-300"
                >
                  Add Policy Link
                </button>
              </div>
              <div className="space-y-2">
                {form.policyLinks.map((link) => (
                  <div key={link.id} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                    <input
                      type="text"
                      value={link.label}
                      onChange={(event) => updatePolicyLink(link.id, "label", event.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      placeholder="Policy label"
                    />
                    <input
                      type="text"
                      value={link.href}
                      onChange={(event) => updatePolicyLink(link.id, "href", event.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      placeholder="/policy-url"
                    />
                    <button
                      type="button"
                      onClick={() => removePolicyLink(link.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Copyright Text</label>
            <input
              type="text"
              value={form.copyrightText}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, copyrightText: event.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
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
            {saving ? "Saving..." : "Save Footer Settings"}
          </button>
        </form>
      ) : null}
    </section>
  );
}

