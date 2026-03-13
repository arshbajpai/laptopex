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

    (async () => {
      try {
        const response = await fetch("/api/admin/profile", {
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
    })();

    return () => {
      ignore = true;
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
