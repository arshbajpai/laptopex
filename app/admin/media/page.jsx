"use client";

import NextImage from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const SORT_OPTIONS = [
  { value: "latest", label: "Latest" },
  { value: "oldest", label: "Oldest" },
  { value: "largest", label: "Largest size" },
  { value: "smallest", label: "Smallest size" },
];

const FILTER_OPTIONS = [
  { value: "", label: "All Types" },
  { value: "jpg", label: "JPG" },
  { value: "jpeg", label: "JPEG" },
  { value: "png", label: "PNG" },
  { value: "webp", label: "WEBP" },
];

function formatBytes(value) {
  const size = Number(value) || 0;
  if (size <= 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB"];
  let number = size;
  let unitIndex = 0;
  while (number >= 1024 && unitIndex < units.length - 1) {
    number /= 1024;
    unitIndex += 1;
  }
  return `${number.toFixed(number >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function formatDate(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString();
}

function formatDimensions(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (w <= 0 || h <= 0) {
    return "-";
  }
  return `${w} x ${h}`;
}

function extractS3KeyFromUrl(url) {
  try {
    const parsed = new URL(String(url || ""));
    const cleanPath = parsed.pathname.replace(/^\/+/, "");
    const segments = cleanPath.split("/");
    if (segments.length <= 1) {
      return "";
    }
    segments.shift();
    return segments.join("/");
  } catch {
    return "";
  }
}

function getExtensionFromFile(fileName = "") {
  const parts = String(fileName).split(".");
  if (parts.length < 2) {
    return "";
  }
  return parts.pop().toLowerCase();
}

function copyText(value) {
  if (!value) {
    return Promise.reject(new Error("Nothing to copy."));
  }
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return Promise.reject(new Error("Clipboard is not supported."));
  }
  return navigator.clipboard.writeText(value);
}

function getImageDimensions(file) {
  return new Promise((resolve) => {
    if (!file || !String(file.type || "").startsWith("image/")) {
      resolve({ width: 0, height: 0 });
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth || 0, height: image.naturalHeight || 0 });
      URL.revokeObjectURL(objectUrl);
    };
    image.onerror = () => {
      resolve({ width: 0, height: 0 });
      URL.revokeObjectURL(objectUrl);
    };
    image.src = objectUrl;
  });
}

function uploadFileWithProgress(file, folder, dimensions, onProgress) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    if (dimensions.width > 0) {
      formData.append("width", String(dimensions.width));
    }
    if (dimensions.height > 0) {
      formData.append("height", String(dimensions.height));
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/uploads");

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) {
        return;
      }
      const progress = Math.min(100, Math.round((event.loaded / event.total) * 100));
      onProgress(progress);
    };

    xhr.onerror = () => {
      reject(new Error("Upload failed."));
    };

    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }

      if (xhr.status < 200 || xhr.status >= 300 || !data?.success) {
        reject(new Error(data?.message || "Upload failed."));
        return;
      }
      resolve(data);
    };

    xhr.send(formData);
  });
}

function buildToast(id, message, tone = "success") {
  return { id, message, tone };
}

function ToastStack({ toasts }) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[80] space-y-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            toast.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : toast.tone === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}

function ImageCard({
  item,
  checked,
  replacing = false,
  onToggle,
  onOpen,
  onCopy,
  onReplace,
  onDelete,
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="absolute left-3 top-3 z-10">
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onToggle(item)}
          className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
        />
      </div>

      <button
        type="button"
        onClick={() => onOpen(item)}
        className="relative block h-44 w-full overflow-hidden bg-slate-100"
      >
        {!loaded ? <div className="absolute inset-0 animate-pulse bg-slate-200" /> : null}
        <NextImage
          src={item.url}
          alt={item.fileName || "Media asset"}
          width={600}
          height={352}
          unoptimized
          onLoad={() => setLoaded(true)}
          className={`h-full w-full object-cover transition-all duration-300 group-hover:scale-105 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
        <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-300 group-hover:bg-black/10" />
      </button>

      <div className="space-y-2 p-3">
        <p className="truncate text-sm font-semibold text-slate-900" title={item.fileName}>
          {item.fileName}
        </p>
        <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
          <span>Size: {formatBytes(item.sizeBytes)}</span>
          <span>Dim: {formatDimensions(item.width, item.height)}</span>
          <span className="col-span-2 truncate" title={item.alt || ""}>
            Alt: {item.alt || "-"}
          </span>
          <span className="col-span-2">Uploaded: {formatDate(item.createdAt)}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onCopy(item)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:text-slate-900"
          >
            Copy URL
          </button>
          <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:text-slate-900">
            {replacing ? "Replacing..." : "Replace"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={replacing}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) {
                  onReplace(item, file);
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => onDelete(item)}
            disabled={replacing}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}

function ConfirmModal({ open, title, message, busy, onCancel, onConfirm }) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {busy ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PreviewModal({
  asset,
  deleting,
  replacing,
  savingAlt,
  onClose,
  onCopyUrl,
  onCopyTag,
  onReplace,
  onDelete,
  onSaveAlt,
}) {
  const [altText, setAltText] = useState("");

  useEffect(() => {
    setAltText(asset?.alt || "");
  }, [asset?._id, asset?.alt]);

  if (!asset) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-4">
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="truncate text-lg font-semibold text-slate-900" title={asset.fileName}>
            {asset.fileName}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>

        <div className="grid gap-0 lg:grid-cols-[1fr_320px]">
          <div className="flex min-h-[320px] items-center justify-center bg-slate-100 p-4">
            <NextImage
              src={asset.url}
              alt={asset.fileName}
              width={Math.max(Number(asset.width) || 1200, 1)}
              height={Math.max(Number(asset.height) || 800, 1)}
              unoptimized
              className="max-h-[70vh] w-auto max-w-full object-contain"
            />
          </div>
          <div className="space-y-3 border-t border-slate-200 p-5 lg:border-l lg:border-t-0">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
              <p><span className="font-semibold text-slate-900">Name:</span> {asset.fileName}</p>
              <p><span className="font-semibold text-slate-900">Size:</span> {formatBytes(asset.sizeBytes)}</p>
              <p><span className="font-semibold text-slate-900">Dimensions:</span> {formatDimensions(asset.width, asset.height)}</p>
              <p><span className="font-semibold text-slate-900">Type:</span> {(asset.fileExtension || "-").toUpperCase()}</p>
              <p><span className="font-semibold text-slate-900">Alt:</span> {asset.alt || "-"}</p>
              <p><span className="font-semibold text-slate-900">Uploaded:</span> {formatDate(asset.createdAt)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Edit Alt Text
              </label>
              <input
                type="text"
                value={altText}
                onChange={(event) => setAltText(event.target.value)}
                placeholder="Describe this image for SEO"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900"
              />
              <button
                type="button"
                onClick={() => onSaveAlt(asset, altText)}
                disabled={savingAlt}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-60"
              >
                {savingAlt ? "Saving..." : "Save Alt Text"}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onCopyUrl(asset)}
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-slate-400"
            >
              Copy URL
            </button>
            <button
              type="button"
              onClick={() => onCopyTag(asset)}
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-slate-400"
            >
              Copy &lt;img&gt; tag
            </button>
            <label className="inline-flex w-full cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-slate-400">
              {replacing ? "Replacing..." : "Replace Image"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={replacing}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) {
                    onReplace(asset, file);
                  }
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => onDelete(asset)}
              disabled={deleting || replacing}
              className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function UploadQueue({ items, onCopy }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Recent Uploads</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <div className="h-24 bg-slate-100">
              {item.previewUrl ? (
                <NextImage
                  src={item.previewUrl}
                  alt={item.name}
                  width={320}
                  height={96}
                  unoptimized
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="space-y-1 p-2.5">
              <p className="truncate text-xs font-semibold text-slate-800" title={item.name}>
                {item.name}
              </p>
              <p className="text-[11px] text-slate-600">{formatBytes(item.size)}</p>
              {item.status === "uploading" ? (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-slate-900 transition-all" style={{ width: `${item.progress}%` }} />
                  </div>
                  <p className="text-[11px] text-slate-600">{item.progress}%</p>
                </div>
              ) : null}
              {item.status === "success" ? (
                <div className="space-y-1">
                  <p className="text-[11px] text-emerald-700">Uploaded</p>
                  <p className="text-[11px] text-slate-600">Dim: {formatDimensions(item.width, item.height)}</p>
                  <button
                    type="button"
                    onClick={() => onCopy(item.url)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-slate-400"
                  >
                    Copy URL
                  </button>
                </div>
              ) : null}
              {item.status === "error" ? (
                <p className="text-[11px] text-rose-700">{item.error || "Upload failed."}</p>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminMediaPage() {
  const fileInputRef = useRef(null);
  const [mediaItems, setMediaItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("latest");
  const [fileExtension, setFileExtension] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [previewAsset, setPreviewAsset] = useState(null);
  const [uploadItems, setUploadItems] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, keys: [] });
  const [savingAlt, setSavingAlt] = useState(false);
  const [replacingAssetId, setReplacingAssetId] = useState("");

  const selectedAssets = useMemo(
    () => mediaItems.filter((item) => selectedIds.has(item._id)),
    [mediaItems, selectedIds],
  );

  const allSelected = useMemo(
    () => mediaItems.length > 0 && mediaItems.every((item) => selectedIds.has(item._id)),
    [mediaItems, selectedIds],
  );

  const showSkeleton = loading && mediaItems.length === 0;

  const pushToast = useCallback((message, tone = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((previous) => [...previous, buildToast(id, message, tone)]);
    setTimeout(() => {
      setToasts((previous) => previous.filter((item) => item.id !== id));
    }, 2800);
  }, []);

  const fetchMedia = useCallback(
    async ({ reset = false, nextPage = 1 } = {}) => {
      if (reset) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      setListError("");

      try {
        const params = new URLSearchParams();
        params.set("page", String(nextPage));
        params.set("limit", "72");
        params.set("sort", sortBy);
        if (fileExtension) {
          params.set("ext", fileExtension);
        }
        if (searchQuery.trim()) {
          params.set("search", searchQuery.trim());
        }

        const response = await fetch(`/api/admin/media?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data?.success) {
          setListError(data?.message || "Failed to fetch media assets.");
          return;
        }

        const incoming = Array.isArray(data.items) ? data.items : [];
        setMediaItems((previous) => {
          if (reset) {
            return incoming;
          }
          const merged = [...previous];
          const existingIds = new Set(previous.map((item) => item._id));
          for (const item of incoming) {
            if (!existingIds.has(item._id)) {
              merged.push(item);
            }
          }
          return merged;
        });
        setHasMore(Boolean(data?.pagination?.hasMore));
        setTotalCount(Number(data?.pagination?.totalCount) || 0);
        setPage(nextPage);
      } catch {
        setListError("Failed to fetch media assets.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [fileExtension, searchQuery, sortBy],
  );

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 250);

    return () => clearTimeout(timeoutId);
  }, [searchInput]);

  useEffect(() => {
    setSelectedIds(new Set());
    fetchMedia({ reset: true, nextPage: 1 });
  }, [fetchMedia]);

  useEffect(() => {
    return () => {
      setUploadItems((previous) => {
        for (const item of previous) {
          if (item.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
        }
        return [];
      });
    };
  }, []);

  function toggleItemSelection(item) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(item._id)) {
        next.delete(item._id);
      } else {
        next.add(item._id);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((previous) => {
      if (allSelected) {
        return new Set();
      }
      const next = new Set(previous);
      for (const item of mediaItems) {
        next.add(item._id);
      }
      return next;
    });
  }

  async function handleCopyUrl(item) {
    try {
      await copyText(item.url);
      pushToast("Image URL Copied");
    } catch {
      pushToast("Copy failed.", "error");
    }
  }

  async function handleCopyTag(item) {
    const tag = `<img src="${item.url}" alt="${item.alt || item.fileName || "image"}" />`;
    try {
      await copyText(tag);
      pushToast("<img> tag copied");
    } catch {
      pushToast("Copy failed.", "error");
    }
  }

  async function handleBulkCopy() {
    if (selectedAssets.length === 0) {
      return;
    }
    const allUrls = selectedAssets.map((item) => item.url).join("\n");
    try {
      await copyText(allUrls);
      pushToast(`${selectedAssets.length} URLs copied`);
    } catch {
      pushToast("Copy failed.", "error");
    }
  }

  async function autoFillMissingAlt() {
    setActionLoading(true);
    try {
      const response = await fetch("/api/admin/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "auto_alt_all" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        pushToast(data?.message || "Alt backfill failed.", "error");
        return;
      }

      await fetchMedia({ reset: true, nextPage: 1 });
      pushToast(`Alt backfill complete (${data.updatedCount || 0} updated)`);
    } catch {
      pushToast("Alt backfill failed.", "error");
    } finally {
      setActionLoading(false);
    }
  }

  async function saveAltForAsset(asset, alt) {
    if (!asset?._id) {
      return;
    }

    setSavingAlt(true);
    try {
      const response = await fetch("/api/admin/media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: asset._id, alt: String(alt || "").trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        pushToast(data?.message || "Failed to update alt.", "error");
        return;
      }

      setMediaItems((previous) =>
        previous.map((item) =>
          item._id === asset._id ? { ...item, alt: data?.item?.alt || "" } : item,
        ),
      );
      setPreviewAsset((previous) =>
        previous && previous._id === asset._id
          ? { ...previous, alt: data?.item?.alt || "" }
          : previous,
      );
      pushToast("Alt text updated");
    } catch {
      pushToast("Failed to update alt.", "error");
    } finally {
      setSavingAlt(false);
    }
  }

  async function replaceMediaAsset(asset, file) {
    if (!asset?._id || !file) {
      return;
    }

    setReplacingAssetId(asset._id);

    try {
      const dimensions = await getImageDimensions(file);
      const formData = new FormData();
      formData.append("file", file);
      formData.append("alt", asset.alt || "");
      if (dimensions.width > 0) {
        formData.append("width", String(dimensions.width));
      }
      if (dimensions.height > 0) {
        formData.append("height", String(dimensions.height));
      }

      const response = await fetch(`/api/admin/media/${asset._id}/replace`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success || !data?.item) {
        pushToast(data?.message || "Failed to replace image.", "error");
        return;
      }

      setMediaItems((previous) =>
        previous.map((item) => (item._id === asset._id ? { ...item, ...data.item } : item)),
      );
      setPreviewAsset((previous) =>
        previous && previous._id === asset._id ? { ...previous, ...data.item } : previous,
      );
      pushToast("Image replaced successfully");
    } catch {
      pushToast("Failed to replace image.", "error");
    } finally {
      setReplacingAssetId("");
    }
  }

  function openDeleteConfirm(keys) {
    if (!Array.isArray(keys) || keys.length === 0) {
      return;
    }
    setConfirmDialog({ open: true, keys });
  }

  async function deleteByKeys(keys) {
    if (!Array.isArray(keys) || keys.length === 0) {
      return;
    }

    setActionLoading(true);
    try {
      const response = await fetch("/api/admin/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        pushToast(data?.message || "Delete failed.", "error");
        return;
      }

      const failedSet = new Set(Array.isArray(data.failedKeys) ? data.failedKeys : []);
      const deletedKeys = new Set(keys.filter((key) => !failedSet.has(key)));

      setMediaItems((previous) => previous.filter((item) => !deletedKeys.has(item.key)));
      setSelectedIds((previous) => {
        const next = new Set(previous);
        for (const item of mediaItems) {
          if (deletedKeys.has(item.key)) {
            next.delete(item._id);
          }
        }
        return next;
      });
      if (previewAsset && deletedKeys.has(previewAsset.key)) {
        setPreviewAsset(null);
      }
      setTotalCount((previous) => Math.max(0, previous - deletedKeys.size));

      if (failedSet.size > 0) {
        pushToast(`${deletedKeys.size} deleted, ${failedSet.size} failed.`, "warning");
      } else {
        pushToast(`${deletedKeys.size} image(s) deleted`);
      }
    } catch {
      pushToast("Delete failed.", "error");
    } finally {
      setActionLoading(false);
      setConfirmDialog({ open: false, keys: [] });
    }
  }

  async function onFilesSelected(files) {
    const inputFiles = Array.from(files || []).filter((file) => String(file.type || "").startsWith("image/"));
    if (inputFiles.length === 0) {
      return;
    }

    const queued = inputFiles.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      width: 0,
      height: 0,
      previewUrl: URL.createObjectURL(file),
      progress: 0,
      status: "uploading",
      error: "",
      url: "",
      key: "",
    }));

    setUploadItems((previous) => [...queued, ...previous].slice(0, 16));

    await Promise.all(
      inputFiles.map(async (file, index) => {
        const queueId = queued[index].id;

        try {
          const dimensions = await getImageDimensions(file);
          setUploadItems((previous) =>
            previous.map((item) =>
              item.id === queueId
                ? { ...item, width: dimensions.width, height: dimensions.height }
                : item,
            ),
          );

          const payload = await uploadFileWithProgress(file, "media-library", dimensions, (progress) => {
            setUploadItems((previous) =>
              previous.map((item) => (item.id === queueId ? { ...item, progress } : item)),
            );
          });

          const media = payload?.media || {};
          const created = {
            _id: media?._id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            key: media?.key || payload?.file?.key || extractS3KeyFromUrl(payload?.file?.url || ""),
            url: media?.url || payload?.file?.url || "",
            fileName: media?.fileName || file.name,
            fileExtension: media?.fileExtension || getExtensionFromFile(file.name),
            contentType: media?.contentType || file.type || "image/*",
            sizeBytes: media?.sizeBytes || file.size || 0,
            width: media?.width || dimensions.width || 0,
            height: media?.height || dimensions.height || 0,
            folder: media?.folder || "media-library",
            createdAt: media?.createdAt || new Date().toISOString(),
          };

          setMediaItems((previous) => {
            const withoutSameKey = previous.filter((item) => item.key !== created.key);
            return [created, ...withoutSameKey];
          });
          setTotalCount((previous) => previous + 1);

          setUploadItems((previous) =>
            previous.map((item) =>
              item.id === queueId
                ? {
                    ...item,
                    status: "success",
                    progress: 100,
                    url: created.url,
                    key: created.key,
                    width: created.width,
                    height: created.height,
                  }
                : item,
            ),
          );
          pushToast(`${file.name} uploaded`);
        } catch (error) {
          setUploadItems((previous) =>
            previous.map((item) =>
              item.id === queueId
                ? { ...item, status: "error", error: error?.message || "Upload failed." }
                : item,
            ),
          );
          pushToast(`${file.name} upload failed`, "error");
        }
      }),
    );
  }

  function handleFileInputChange(event) {
    void onFilesSelected(event.target.files || []);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    void onFilesSelected(event.dataTransfer.files || []);
  }

  function triggerFileDialog() {
    fileInputRef.current?.click();
  }

  return (
    <section className="space-y-5">
      <ToastStack toasts={toasts} />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Media Library</h1>
            <p className="mt-1 text-sm text-slate-600">
              Upload, manage, and reuse S3 images across products, blogs, and banners.
            </p>
          </div>
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700">
            Total: {totalCount}
          </p>
        </div>

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            setDragActive(false);
          }}
          onDrop={handleDrop}
          className={`mt-5 rounded-2xl border-2 border-dashed p-5 text-center transition-all ${
            dragActive
              ? "border-slate-900 bg-slate-50"
              : "border-slate-300 bg-white"
          }`}
        >
          <p className="text-base font-semibold text-slate-900">Drag &amp; Drop Images Here</p>
          <p className="mt-1 text-sm text-slate-600">JPG, PNG, WEBP. Multiple files supported.</p>
          <button
            type="button"
            onClick={triggerFileDialog}
            className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 sm:w-auto"
          >
            Select Files
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleFileInputChange}
          />
        </div>

        <UploadQueue
          items={uploadItems}
          onCopy={(url) => {
            void copyText(url)
              .then(() => pushToast("Image URL Copied"))
              .catch(() => pushToast("Copy failed.", "error"));
          }}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_160px]">
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by image name..."
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-slate-900"
          />
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-900"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={fileExtension}
            onChange={(event) => setFileExtension(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-slate-900"
          >
            {FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAll}
              className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
            />
            Select All
          </label>
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600">
            Selected: {selectedAssets.length}
          </span>
          <button
            type="button"
            onClick={handleBulkCopy}
            disabled={selectedAssets.length === 0}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Bulk Copy URLs
          </button>
          <button
            type="button"
            onClick={() => openDeleteConfirm(selectedAssets.map((item) => item.key))}
            disabled={selectedAssets.length === 0}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Bulk Delete
          </button>
          <button
            type="button"
            onClick={() => {
              void autoFillMissingAlt();
            }}
            disabled={actionLoading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {actionLoading ? "Processing..." : "Auto Fill Missing Alt"}
          </button>
        </div>
      </div>

      {listError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {listError}
        </div>
      ) : null}

      {showSkeleton ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, index) => (
            <div key={`skeleton-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-3">
              <div className="h-40 animate-pulse rounded-xl bg-slate-200" />
              <div className="mt-3 h-3 w-4/5 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-3 w-3/5 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 h-8 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </div>
      ) : null}

      {!showSkeleton && mediaItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600">
          No images found.
        </div>
      ) : null}

      {!showSkeleton && mediaItems.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {mediaItems.map((item) => (
            <ImageCard
              key={item._id}
              item={item}
              checked={selectedIds.has(item._id)}
              replacing={replacingAssetId === item._id}
              onToggle={toggleItemSelection}
              onOpen={setPreviewAsset}
              onCopy={(asset) => void handleCopyUrl(asset)}
              onReplace={(asset, file) => {
                void replaceMediaAsset(asset, file);
              }}
              onDelete={(asset) => openDeleteConfirm([asset.key])}
            />
          ))}
        </div>
      ) : null}

      {hasMore ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => fetchMedia({ reset: false, nextPage: page + 1 })}
            disabled={loadingMore}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-60"
          >
            {loadingMore ? "Loading..." : "Load More"}
          </button>
        </div>
      ) : null}

      <ConfirmModal
        open={confirmDialog.open}
        title="Delete Images"
        message={`Delete ${confirmDialog.keys.length} image(s)? This action cannot be undone.`}
        busy={actionLoading}
        onCancel={() => setConfirmDialog({ open: false, keys: [] })}
        onConfirm={() => {
          void deleteByKeys(confirmDialog.keys);
        }}
      />

      <PreviewModal
        asset={previewAsset}
        deleting={actionLoading}
        replacing={Boolean(previewAsset?._id) && replacingAssetId === previewAsset?._id}
        savingAlt={savingAlt}
        onClose={() => setPreviewAsset(null)}
        onCopyUrl={(item) => {
          void handleCopyUrl(item);
        }}
        onCopyTag={(item) => {
          void handleCopyTag(item);
        }}
        onReplace={(item, file) => {
          void replaceMediaAsset(item, file);
        }}
        onDelete={(item) => openDeleteConfirm([item.key])}
        onSaveAlt={(item, alt) => {
          void saveAltForAsset(item, alt);
        }}
      />
    </section>
  );
}
