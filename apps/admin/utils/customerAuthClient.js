export const CUSTOMER_AUTH_UPDATED_EVENT = "laptopex:customer-auth-updated";
export const CUSTOMER_AUTH_REQUIRED_EVENT = "laptopex:customer-auth-required";
export const CUSTOMER_AUTH_SUCCESS_EVENT = "laptopex:customer-auth-success";

function isBrowser() {
  return typeof window !== "undefined";
}

export function getCustomerAuthUpdatedEventName() {
  return CUSTOMER_AUTH_UPDATED_EVENT;
}

export function getCustomerAuthRequiredEventName() {
  return CUSTOMER_AUTH_REQUIRED_EVENT;
}

export function getCustomerAuthSuccessEventName() {
  return CUSTOMER_AUTH_SUCCESS_EVENT;
}

export function dispatchCustomerAuthUpdated(payload = {}) {
  if (!isBrowser()) {
    return;
  }
  window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_UPDATED_EVENT, { detail: payload }));
}

export function dispatchCustomerAuthRequired(payload = {}) {
  if (!isBrowser()) {
    return;
  }
  window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_REQUIRED_EVENT, { detail: payload }));
}

export function dispatchCustomerAuthSuccess(payload = {}) {
  if (!isBrowser()) {
    return;
  }
  window.dispatchEvent(new CustomEvent(CUSTOMER_AUTH_SUCCESS_EVENT, { detail: payload }));
}

export async function fetchCurrentCustomer() {
  if (!isBrowser()) {
    return { authenticated: false, user: null };
  }

  try {
    const response = await fetch("/api/auth/me", {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) {
      return { authenticated: false, user: null };
    }
    const data = await response.json().catch(() => ({}));
    return {
      authenticated: Boolean(data?.authenticated),
      user: data?.user || null,
    };
  } catch {
    return { authenticated: false, user: null };
  }
}

