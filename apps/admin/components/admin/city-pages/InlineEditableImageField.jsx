"use client";

import Image from "next/image";
import { useState } from "react";

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5">
      <path
        d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.04a1.003 1.003 0 0 0 0-1.42l-2.5-2.5a1.003 1.003 0 0 0-1.42 0l-1.96 1.96 3.75 3.75 2.13-1.79z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function InlineEditableImageField({
  label,
  imageUrl,
  onChange,
  folder = "city-pages",
  description = "",
}) {
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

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

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success || !data?.file?.url) {
        setError(data?.message || "Failed to upload image.");
        return;
      }

      onChange(data.file.url);
    } catch {
      setError("Failed to upload image.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          {description ? <p className="mt-1 text-xs text-slate-500">{description}</p> : null}
        </div>

        {!editing ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <PencilIcon />
            Edit
          </button>
        ) : null}
      </div>

      {imageUrl ? (
        <Image
          src={imageUrl}
          alt={label}
          width={640}
          height={160}
          unoptimized
          className="mt-3 h-40 w-full rounded-lg border border-slate-200 object-cover"
        />
      ) : (
        <div className="mt-3 flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
          No image selected
        </div>
      )}

      {!editing ? <p className="mt-2 break-all text-xs text-slate-600">{imageUrl || "Not set"}</p> : null}

      {editing ? (
        <div className="mt-3 space-y-3">
          <input
            type="text"
            value={imageUrl || ""}
            onChange={(event) => onChange(event.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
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

          {error ? (
            <p className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      ) : null}
    </article>
  );
}
