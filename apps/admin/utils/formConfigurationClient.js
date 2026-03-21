import { cloneDefaultFormConfiguration, normalizeFormConfigurationKey } from "@/config/form-configurations-defaults";

const formConfigPromiseCache = new Map();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function getDefaultFormConfiguration(formKey) {
  return clone(cloneDefaultFormConfiguration(formKey));
}

export async function fetchFormConfiguration(formKey) {
  const key = normalizeFormConfigurationKey(formKey);
  if (!key || typeof window === "undefined") {
    return getDefaultFormConfiguration(key || "contact-page-form");
  }

  if (!formConfigPromiseCache.has(key)) {
    formConfigPromiseCache.set(
      key,
      (async () => {
        try {
          const response = await fetch(`/api/form-configurations/${encodeURIComponent(key)}`, {
            method: "GET",
            cache: "no-store",
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data?.form) {
            return getDefaultFormConfiguration(key);
          }
          return clone(data.form);
        } catch {
          return getDefaultFormConfiguration(key);
        }
      })(),
    );
  }

  const resolved = await formConfigPromiseCache.get(key);
  return clone(resolved);
}
