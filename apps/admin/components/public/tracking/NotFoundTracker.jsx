"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function NotFoundTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname === "/" || pathname.startsWith("/admin")) {
      return;
    }

    fetch("/api/seo/404-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}

