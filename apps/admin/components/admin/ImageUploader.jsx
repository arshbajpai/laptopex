"use client";

import Image from "next/image";
import { useState } from "react";

function extractS3KeyFromUrl(url) {
  try {
    const parsed = new URL(url);
    const cleanPath = parsed.pathname.replace(/^\/+/, "");
    const segments = cleanPath.split("/");
    if (segments.length <= 1) {
      return null;
    }
    segments.shift();
    return segments.join("/");
  } catch {
    return null;
  }
}

export default function ImageUploader({
  images = [],
  onChange,
  disabled = false,
  folder = "products",
  title = "Upload images",
  subtitle = "PNG, JPG, WEBP up to 10MB each",
  multiple = true,
  enableAltEditor = false,
  enableReplace = false,
  deleteFromStorageOnRemove = true,
}) {
  const [uploading, setUploading] = useState(false);
  const [replacingIndex, setReplacingIndex] = useState(-1);
  const [error, setError] = useState("");

  async function uploadFile(file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);

    const response = await fetch("/api/admin/uploads", {
      method: "POST",
      body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.success || !data?.file?.url) {
      throw new Error(data?.message || "Upload failed.");
    }

    return {
      url: data.file.url,
      key: data.file.key || extractS3KeyFromUrl(data.file.url),
      alt: data?.media?.alt || "",
    };
  }

  async function handleFileChange(event) {
    const selectedFiles = Array.from(event.target.files || []);
    if (selectedFiles.length === 0 || disabled) {
      return;
    }

    setUploading(true);
    setError("");

    try {
      const uploadedImages = [];
      for (const file of selectedFiles) {
        const uploaded = await uploadFile(file);
        uploadedImages.push(uploaded);
      }

      onChange((previous) => (multiple ? [...previous, ...uploadedImages] : uploadedImages.slice(0, 1)));
    } catch (uploadError) {
      setError(uploadError?.message || "Failed to upload image.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleDelete(index) {
    if (disabled) {
      return;
    }

    const image = images[index];
    const key = image?.key || extractS3KeyFromUrl(image?.url || "");

    setError("");

    if (deleteFromStorageOnRemove && key) {
      const response = await fetch("/api/admin/uploads", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to delete image from storage.");
        return;
      }
    }

    onChange((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
  }

  async function handleReplace(index, event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || disabled) {
      return;
    }

    setReplacingIndex(index);
    setError("");

    try {
      const uploaded = await uploadFile(file);
      onChange((previous) =>
        previous.map((item, itemIndex) =>
          itemIndex === index
            ? {
                ...item,
                url: uploaded.url,
                key: uploaded.key || "",
                alt: item?.alt || uploaded.alt || "",
              }
            : item,
        ),
      );
    } catch (replaceError) {
      setError(replaceError?.message || "Failed to replace image.");
    } finally {
      setReplacingIndex(-1);
    }
  }

  function handleAltChange(index, value) {
    onChange((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, alt: String(value || "") } : item,
      ),
    );
  }

  return (
    <div>
      <label
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          disabled
            ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
            : "border-slate-300 bg-slate-50 text-slate-600 hover:border-slate-900 hover:bg-white"
        }`}
      >
        <span className="text-sm font-medium">{title}</span>
        <span className="mt-1 text-xs text-slate-500">{subtitle}</span>
        <input
          type="file"
          multiple={multiple}
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
          disabled={disabled || uploading}
        />
      </label>

      {uploading ? (
        <p className="mt-3 text-sm text-slate-600">Uploading images...</p>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      {images.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {images.map((image, index) => (
            <div
              key={`${image.url}-${index}`}
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white p-2"
            >
              <Image
                src={image.url}
                alt={`Product ${index + 1}`}
                width={320}
                height={128}
                unoptimized
                className="h-32 w-full rounded-lg object-cover"
              />
              <div className="mt-2 flex items-center gap-2">
                {enableReplace ? (
                  <label className="inline-flex cursor-pointer items-center rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:border-slate-400">
                    {replacingIndex === index ? "Replacing..." : "Replace"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={disabled || uploading || replacingIndex === index}
                      onChange={(event) => {
                        void handleReplace(index, event);
                      }}
                    />
                  </label>
                ) : null}
                <button
                  type="button"
                  onClick={() => handleDelete(index)}
                  disabled={disabled || uploading || replacingIndex === index}
                  className="rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
              {enableAltEditor ? (
                <div className="mt-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Alt Text</label>
                  <input
                    type="text"
                    value={image?.alt || ""}
                    onChange={(event) => handleAltChange(index, event.target.value)}
                    disabled={disabled}
                    placeholder="Describe this image"
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                  />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
