"use client";

import { createContext, useContext, useEffect, useState } from "react";

const PublicAdminEditContext = createContext({
  canEdit: false,
  loading: true,
  profile: null,
});

export function PublicAdminEditProvider({ children }) {
  const [state, setState] = useState({
    canEdit: false,
    loading: true,
    profile: null,
  });

  useEffect(() => {
    let ignore = false;
    let timeoutId = null;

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

    async function resolveAdminAccess() {
      try {
        const response = await fetch("/api/public-admin/profile", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (ignore) {
          return;
        }

        if (!response.ok || !data?.success || !data?.profile) {
          setState({
            canEdit: false,
            loading: false,
            profile: null,
          });
          return;
        }

        setState({
          canEdit: true,
          loading: false,
          profile: data.profile,
        });
      } catch {
        if (!ignore) {
          setState({
            canEdit: false,
            loading: false,
            profile: null,
          });
        }
      }
    }

    const cleanupLoad = runAfterLoad(() => {
      timeoutId = window.setTimeout(() => {
        resolveAdminAccess();
      }, 900);
    });

    return () => {
      ignore = true;
      cleanupLoad();
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return (
    <PublicAdminEditContext.Provider value={state}>
      {children}
    </PublicAdminEditContext.Provider>
  );
}

export function usePublicAdminEdit() {
  return useContext(PublicAdminEditContext);
}
