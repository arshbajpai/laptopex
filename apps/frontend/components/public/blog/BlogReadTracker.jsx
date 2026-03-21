"use client";

import { useEffect } from "react";
import { trackWebsiteEvent } from "@/utils/eventTrackerClient";
import { sendVisitorTrackEvent } from "@/utils/visitorTrackingClient";

const queueTrackingEnabled = process.env.NEXT_PUBLIC_TRACKING_QUEUE_ENABLED === "true";

function normalizeText(value) {
  return String(value || "").trim();
}

export default function BlogReadTracker({ slug = "", title = "" }) {
  useEffect(() => {
    const safeSlug = normalizeText(slug);
    if (!safeSlug) {
      return;
    }

    const payload = {
      metadata: {
        slug: safeSlug,
        title: normalizeText(title).slice(0, 180),
      },
    };

    if (queueTrackingEnabled) {
      trackWebsiteEvent("blog_read", payload);
      return;
    }

    sendVisitorTrackEvent("blog_read", payload);
  }, [slug, title]);

  return null;
}
