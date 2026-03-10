"use client";

import { useEffect } from "react";
import { sendVisitorTrackEvent } from "@/utils/visitorTrackingClient";

function normalizeText(value) {
  return String(value || "").trim();
}

export default function BlogReadTracker({ slug = "", title = "" }) {
  useEffect(() => {
    const safeSlug = normalizeText(slug);
    if (!safeSlug) {
      return;
    }
    sendVisitorTrackEvent("blog_read", {
      metadata: {
        slug: safeSlug,
        title: normalizeText(title).slice(0, 180),
      },
    });
  }, [slug, title]);

  return null;
}

