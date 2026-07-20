"use client";

import { useEffect, useState } from "react";

function runAfterLoad(callback) {
  if (typeof window === "undefined") {
    return () => {};
  }

  if (document.readyState === "complete") {
    callback();
    return () => {};
  }

  const handleLoad = () => {
    window.removeEventListener("load", handleLoad);
    callback();
  };

  window.addEventListener("load", handleLoad, { once: true });
  return () => {
    window.removeEventListener("load", handleLoad);
  };
}

export default function DeferredClientMount({
  children,
  delayMs = 0,
  fallback = null,
  fallbackClassName = "",
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let timeoutId = null;
    const cleanupLoad = runAfterLoad(() => {
      timeoutId = window.setTimeout(() => {
        setMounted(true);
      }, Math.max(0, Number(delayMs) || 0));
    });

    return () => {
      cleanupLoad();
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [delayMs]);

  if (mounted) {
    return children;
  }

  if (fallback) {
    return fallback;
  }

  return fallbackClassName ? <div className={fallbackClassName} aria-hidden="true" /> : null;
}
