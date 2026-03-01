"use client";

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
}) {
  const [uploading, setUploading] = useState(false);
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

    if (key) {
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
              className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <img
                src={image.url}
                alt={`Product ${index + 1}`}
                className="h-32 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleDelete(index)}
                disabled={disabled || uploading}
                className="absolute right-2 top-2 rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
