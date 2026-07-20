"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { usePublicAdminEdit } from "@/components/public/admin/PublicAdminEditProvider";
import { canUseNextImageOptimization } from "@/utils/imageOptimization";

function parsePath(path) {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .map((segment) => (String(Number(segment)) === segment ? Number(segment) : segment));
}

function renderLaptopexBrandText(textValue) {
  const text = String(textValue || "");
  if (!text) {
    return "";
  }

  const parts = [];
  const regex = /laptopex/gi;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }

    parts.push(
      <span key={`laptopex-${start}`} className="whitespace-nowrap">
        <span className="text-[#f7a400]">LAPTOP</span>
        <span className="text-black">EX</span>
      </span>,
    );

    lastIndex = end;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

function setNestedValue(target, path, value) {
  const keys = parsePath(path);
  if (keys.length === 0) {
    return target;
  }

  const nextTarget = Array.isArray(target) ? [...target] : { ...(target || {}) };
  let current = nextTarget;

  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index];
    const nextKey = keys[index + 1];
    const existing = current[key];

    if (existing === undefined || existing === null) {
      current[key] = typeof nextKey === "number" ? [] : {};
    } else if (Array.isArray(existing)) {
      current[key] = [...existing];
    } else if (typeof existing === "object") {
      current[key] = { ...existing };
    } else {
      current[key] = typeof nextKey === "number" ? [] : {};
    }

    current = current[key];
  }

  current[keys[keys.length - 1]] = value;
  return nextTarget;
}

function PencilButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute -right-2 -top-2 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg transition hover:bg-slate-700"
      title="Edit"
      aria-label="Edit"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
        <path
          d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.04a1.003 1.003 0 0 0 0-1.42l-2.5-2.5a1.003 1.003 0 0 0-1.42 0l-1.96 1.96 3.75 3.75 2.13-1.79z"
          fill="currentColor"
        />
      </svg>
    </button>
  );
}

function EditModal({
  open,
  title,
  value,
  onChange,
  onCancel,
  onSave,
  saving,
  error = "",
  multiline = true,
  rows = 6,
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-2xl">
        <h3 className="text-lg font-semibold text-slate-900">{title || "Edit Content"}</h3>

        <div className="mt-4">
          {multiline ? (
            <textarea
              rows={rows}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          ) : (
            <input
              type="text"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          )}
        </div>

        {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

async function saveCityPageScopedField({
  cityPageId,
  resourceType = "city-page",
  resourceId = "",
  scope = "content",
  path,
  value,
}) {
  const effectiveResourceId = resourceId || cityPageId;

  let currentPayload = null;
  let saveUrl = "";
  let saveMethod = "PUT";
  let saveBody = {};

  if (resourceType === "home-page") {
    const loadErrorMessage = "Failed to load home page draft.";
    const homeResponse = await fetch("/api/admin/pages/home", {
      method: "GET",
      cache: "no-store",
    });
    const homePayload = await homeResponse.json().catch(() => ({}));

    if (!homeResponse.ok || !homePayload?.success || !homePayload?.draft) {
      throw new Error(homePayload?.message || loadErrorMessage);
    }

    currentPayload = homePayload.draft;
    saveUrl = "/api/admin/pages/home";
  } else {
    const loadErrorMessage = "Failed to load city page draft.";
    const pageResponse = await fetch(`/api/admin/city-pages/${effectiveResourceId}`, {
      method: "GET",
      cache: "no-store",
    });
    const pagePayload = await pageResponse.json().catch(() => ({}));

    if (!pageResponse.ok || !pagePayload?.cityPage) {
      throw new Error(pagePayload?.message || loadErrorMessage);
    }

    currentPayload = pagePayload.cityPage;
    saveUrl = `/api/admin/city-pages/${effectiveResourceId}`;
  }

  const currentScopeValue =
    currentPayload?.[scope] && typeof currentPayload?.[scope] === "object"
      ? currentPayload[scope]
      : {};

  const nextScopeValue = setNestedValue(currentScopeValue, path, value);
  if (resourceType === "home-page") {
    const nextPayload = { ...(currentPayload || {}), [scope]: nextScopeValue };
    saveMethod = "POST";
    saveBody = { homePage: nextPayload };
  } else {
    saveBody = { [scope]: nextScopeValue };
  }

  const saveResponse = await fetch(saveUrl, {
    method: saveMethod,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(saveBody),
  });

  const savePayload = await saveResponse.json().catch(() => ({}));
  if (!saveResponse.ok) {
    throw new Error(savePayload?.message || "Failed to save draft content.");
  }

  return savePayload;
}

export function CityInlineEditableText({
  value,
  cityPageId = "",
  resourceType = "city-page",
  resourceId = "",
  scope = "content",
  path,
  enabled = false,
  className = "",
  wrapperClassName = "",
  wrapperAs,
  as = "span",
  multilineDisplay = false,
  modalTitle = "Edit Content",
  modalMultiline = true,
  modalRows = 6,
  reloadOnSave = false,
  highlightLaptopex = false,
}) {
  const Component = as;
  const Wrapper = wrapperAs || (as === "span" ? "span" : "div");
  const [localValue, setLocalValue] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [draftValue, setDraftValue] = useState(value ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { canEdit: canUseInlineEditing } = usePublicAdminEdit();

  useEffect(() => {
    const normalized = value ?? "";
    setLocalValue(normalized);
    setDraftValue(normalized);
  }, [value]);

  const effectiveResourceId = resourceId || cityPageId;
  const canEdit = useMemo(() => {
    if (!enabled || !path || !canUseInlineEditing) {
      return false;
    }

    if (resourceType === "home-page") {
      return true;
    }

    return Boolean(effectiveResourceId);
  }, [canUseInlineEditing, enabled, path, resourceType, effectiveResourceId]);

  async function handleSave() {
    if (!canEdit || saving) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      await saveCityPageScopedField({
        cityPageId,
        resourceType,
        resourceId: effectiveResourceId,
        scope,
        path,
        value: draftValue,
      });

      setLocalValue(draftValue);
      setOpen(false);
      if (reloadOnSave && typeof window !== "undefined") {
        window.location.reload();
      }
    } catch (saveError) {
      setError(saveError?.message || "Failed to save content.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Wrapper className={`relative ${wrapperClassName}`.trim()}>
      <Component className={className}>
        {multilineDisplay ? (
          <span className="whitespace-pre-line">
            {highlightLaptopex ? renderLaptopexBrandText(localValue) : localValue}
          </span>
        ) : highlightLaptopex ? (
          renderLaptopexBrandText(localValue)
        ) : (
          localValue
        )}
      </Component>

      {canEdit ? <PencilButton onClick={() => setOpen(true)} /> : null}

      <EditModal
        open={open}
        title={modalTitle}
        value={draftValue}
        onChange={setDraftValue}
        onCancel={() => {
          setOpen(false);
          setDraftValue(localValue);
          setError("");
        }}
        onSave={handleSave}
        saving={saving}
        error={error}
        multiline={modalMultiline}
        rows={modalRows}
      />
    </Wrapper>
  );
}

export function CityInlineEditableImage({
  src,
  alt = "",
  cityPageId = "",
  resourceType = "city-page",
  resourceId = "",
  scope = "content",
  path,
  enabled = false,
  className = "",
  wrapperClassName = "",
  folder = "city-pages",
  modalTitle = "Edit Image",
  reloadOnSave = false,
  priority = false,
  loading,
  fetchPriority,
  sizes,
  optimizeImage = false,
  width = 1200,
  height = 800,
}) {
  const [localSrc, setLocalSrc] = useState(src || "");
  const [open, setOpen] = useState(false);
  const [draftSrc, setDraftSrc] = useState(src || "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const { canEdit: canUseInlineEditing } = usePublicAdminEdit();

  useEffect(() => {
    const normalized = src || "";
    setLocalSrc(normalized);
    setDraftSrc(normalized);
  }, [src]);

  const effectiveResourceId = resourceId || cityPageId;
  const canEdit =
    Boolean(canUseInlineEditing && enabled && path) &&
    (resourceType === "home-page" ? true : Boolean(effectiveResourceId));
  const canOptimizeLocalImage = optimizeImage && canUseNextImageOptimization(localSrc);
  const canOptimizeDraftImage = optimizeImage && canUseNextImageOptimization(draftSrc);

  async function handleSave() {
    if (!canEdit || saving) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      await saveCityPageScopedField({
        cityPageId,
        resourceType,
        resourceId: effectiveResourceId,
        scope,
        path,
        value: draftSrc,
      });

      setLocalSrc(draftSrc);
      setOpen(false);
      if (reloadOnSave && typeof window !== "undefined") {
        window.location.reload();
      }
    } catch (saveError) {
      setError(saveError?.message || "Failed to save image.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpload(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setUploading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);

      const response = await fetch("/api/admin/uploads", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success || !payload?.file?.url) {
        throw new Error(payload?.message || "Failed to upload image.");
      }

      setDraftSrc(payload.file.url);
    } catch (uploadError) {
      setError(uploadError?.message || "Failed to upload image.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <div className={`relative ${wrapperClassName}`.trim()}>
      {localSrc ? (
        <Image
          src={localSrc}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
          loading={loading}
          fetchPriority={fetchPriority}
          unoptimized={!canOptimizeLocalImage}
          className={className}
        />
      ) : (
        <div className="flex h-28 w-full items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
          No image
        </div>
      )}

      {canEdit ? <PencilButton onClick={() => setOpen(true)} /> : null}

      {error ? <p className="mt-1 text-xs font-medium text-rose-600">{error}</p> : null}

      {open ? (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-900">{modalTitle}</h3>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={draftSrc}
                onChange={(event) => setDraftSrc(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                placeholder="https://..."
              />

              <input
                type="file"
                accept="image/*"
                onChange={handleUpload}
                disabled={uploading}
                className="block w-full cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <p className="text-xs text-slate-500">
                {uploading ? "Uploading image..." : "Upload image and URL will auto-fill."}
              </p>

              {draftSrc ? (
                <Image
                  src={draftSrc}
                  alt={alt}
                  width={width}
                  height={height}
                  unoptimized={!canOptimizeDraftImage}
                  className="h-48 w-full rounded-lg border border-slate-200 object-cover"
                />
              ) : null}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setDraftSrc(localSrc);
                  setError("");
                }}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CityInlineEditableSelect({
  value,
  cityPageId = "",
  resourceType = "city-page",
  resourceId = "",
  scope = "content",
  path,
  enabled = false,
  options = [],
  className = "",
  wrapperClassName = "",
  wrapperAs = "span",
  modalTitle = "Edit Value",
  valueType = "string",
  reloadOnSave = false,
}) {
  const Wrapper = wrapperAs;
  const [localValue, setLocalValue] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [draftValue, setDraftValue] = useState(String(value ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { canEdit: canUseInlineEditing } = usePublicAdminEdit();

  useEffect(() => {
    const normalized = value ?? "";
    setLocalValue(normalized);
    setDraftValue(String(normalized));
  }, [value]);

  const effectiveResourceId = resourceId || cityPageId;
  const canEdit = useMemo(() => {
    if (!enabled || !path || !canUseInlineEditing) {
      return false;
    }

    if (resourceType === "home-page") {
      return true;
    }

    return Boolean(effectiveResourceId);
  }, [canUseInlineEditing, enabled, path, resourceType, effectiveResourceId]);

  const selectedLabel = useMemo(() => {
    const match = options.find((option) => String(option.value) === String(localValue));
    return match?.label || String(localValue || "");
  }, [localValue, options]);

  async function handleSave() {
    if (!canEdit || saving) {
      return;
    }

    let parsedValue = draftValue;
    if (valueType === "number") {
      const asNumber = Number(draftValue);
      if (!Number.isFinite(asNumber)) {
        setError("Please select a valid number.");
        return;
      }
      parsedValue = asNumber;
    }

    setSaving(true);
    setError("");

    try {
      await saveCityPageScopedField({
        cityPageId,
        resourceType,
        resourceId: effectiveResourceId,
        scope,
        path,
        value: parsedValue,
      });

      setLocalValue(parsedValue);
      setOpen(false);
      if (reloadOnSave && typeof window !== "undefined") {
        window.location.reload();
      }
    } catch (saveError) {
      setError(saveError?.message || "Failed to save value.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Wrapper className={`relative ${wrapperClassName}`.trim()}>
      <span className={className}>{selectedLabel || "Not set"}</span>
      {canEdit ? <PencilButton onClick={() => setOpen(true)} /> : null}

      {open ? (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-900">{modalTitle}</h3>

            <div className="mt-4">
              <select
                value={draftValue}
                onChange={(event) => setDraftValue(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              >
                {options.map((option) => (
                  <option key={String(option.value)} value={String(option.value)}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setDraftValue(String(localValue ?? ""));
                  setError("");
                }}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Wrapper>
  );
}
