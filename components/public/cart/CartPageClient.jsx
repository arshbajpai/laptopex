"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  clearCart,
  getCartUpdatedEventName,
  readCartItems,
  removeCartItem,
  updateCartItemQuantity,
} from "@/utils/cartClient";
import {
  getAvailablePaymentMethods,
  getPaymentMethodLabel,
  normalizePincode,
} from "@/utils/checkoutRules";
import {
  LOCATION_SOURCE,
  ensureLocationCookies,
  fetchCityFromPincode,
  getLocationUpdatedEventName,
  readLocationFromCookies,
  requestAndPersistGpsLocation,
  saveLocationToCookies,
} from "@/utils/locationClient";
import {
  dispatchCustomerAuthRequired,
  fetchCurrentCustomer,
  getCustomerAuthUpdatedEventName,
} from "@/utils/customerAuthClient";
import { ensureRfidCookie } from "@/utils/rfidClient";
import { getVisitorTrackingContext } from "@/utils/visitorTrackingClient";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import DeliveryPromiseCard from "@/components/public/DeliveryPromiseCard";

function formatCurrency(value) {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

const EMPTY_CUSTOMER = {
  name: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  pincode: "",
};

const DEFAULT_CHECKOUT_SETTINGS = {
  codConfirmationFee: 100,
  codMessage:
    "100 rup has to be pay for Order confirmation, our Executive will call you for order confirmation before order placement.",
  payAfterDeliveryMessage:
    "Place the order. Our technical person will visit your place, you have to pay only if you are satisfied. After that you have 20 Days Return and Replacement. At least your satisfaction is important for us.",
  payAfterDeliveryPincodes: [],
  phonePe: {
    enabled: true,
  },
};

function buildVariationLabel(variation) {
  if (!variation || typeof variation !== "object") {
    return "";
  }

  const options = Array.isArray(variation.options)
    ? variation.options
        .map((item) => ({
          code: String(item?.code || "").trim(),
          name: String(item?.name || "").trim(),
          value: String(item?.value || "").trim(),
        }))
        .filter((item) => item.code && item.value)
    : [];
  if (options.length > 0) {
    return options.map((item) => `${item.name || item.code}: ${item.value}`).join(" | ");
  }

  const parts = [];
  if (variation.ram) {
    parts.push(variation.ram);
  }
  if (variation.storage) {
    parts.push(variation.storage);
  }
  if (!parts.length && variation.sku) {
    parts.push(variation.sku);
  }
  return parts.join(" / ");
}

function isValidEmail(value) {
  const email = String(value || "").trim();
  if (!email) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function CartPageClient() {
  const [items, setItems] = useState([]);
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [checkoutSettings, setCheckoutSettings] = useState(DEFAULT_CHECKOUT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [createAccount, setCreateAccount] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState("guest");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [locationSource, setLocationSource] = useState("");
  const [locationPromptState, setLocationPromptState] = useState("idle");
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const manualPincodeVersionRef = useRef(0);
  const lastManualPincodeRef = useRef("");

  useEffect(() => {
    function syncFromStorage() {
      setItems(readCartItems());
    }

    syncFromStorage();
    window.addEventListener(getCartUpdatedEventName(), syncFromStorage);
    window.addEventListener("storage", syncFromStorage);

    return () => {
      window.removeEventListener(getCartUpdatedEventName(), syncFromStorage);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadCheckoutSettings() {
      setSettingsLoading(true);
      try {
        const response = await fetch("/api/settings/checkout", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data?.settings) {
          return;
        }

        if (!cancelled) {
          setCheckoutSettings((previous) => ({
            ...previous,
            ...data.settings,
            phonePe: {
              ...previous.phonePe,
              ...(data.settings.phonePe || {}),
            },
          }));
        }
      } catch {
        // Keep defaults.
      } finally {
        if (!cancelled) {
          setSettingsLoading(false);
        }
      }
    }

    loadCheckoutSettings();

    return () => {
      cancelled = true;
    };
  }, []);

  const applyLocationToCustomer = useCallback((location, { force = false } = {}) => {
    if (!location?.city || !location?.pincode) {
      return;
    }

    setCustomer((previous) => ({
      ...previous,
      city: force || !previous.city.trim() ? location.city : previous.city,
      pincode:
        force || !normalizePincode(previous.pincode)
          ? location.pincode
          : previous.pincode,
    }));
    setLocationSource(location.locationSource || "");
  }, []);

  const requestExactGpsLocation = useCallback(async () => {
    if (locationPromptState === "requesting") {
      return;
    }

    setLocationPromptState("requesting");
    const result = await requestAndPersistGpsLocation({ fallbackToIp: false });
    const latest = result?.location || readLocationFromCookies();

    if (latest) {
      applyLocationToCustomer(latest, { force: true });
    }

    if (result?.resolvedFrom === LOCATION_SOURCE.gps) {
      setLocationPromptState("granted");
      return;
    }

    setLocationPromptState("denied");
  }, [applyLocationToCustomer, locationPromptState]);

  useEffect(() => {
    let cancelled = false;
    let timeoutId = null;

    function syncLocationFromCookies() {
      if (cancelled) {
        return;
      }
      const location = readLocationFromCookies();
      if (location) {
        applyLocationToCustomer(location);
      }
    }

    async function bootstrapLocationOnCheckout() {
      const existing = readLocationFromCookies();
      if (existing) {
        applyLocationToCustomer(existing);
        return;
      }

      const detected = await ensureLocationCookies();
      if (!cancelled && detected) {
        applyLocationToCustomer(detected, { force: true });
      }
    }

    function scheduleLocationBootstrap() {
      timeoutId = window.setTimeout(() => {
        bootstrapLocationOnCheckout();
      }, 1200);
    }

    syncLocationFromCookies();

    if (document.readyState === "complete") {
      scheduleLocationBootstrap();
    } else {
      window.addEventListener("load", scheduleLocationBootstrap, { once: true });
    }

    window.addEventListener(getLocationUpdatedEventName(), syncLocationFromCookies);

    return () => {
      cancelled = true;
      window.removeEventListener("load", scheduleLocationBootstrap);
      window.removeEventListener(getLocationUpdatedEventName(), syncLocationFromCookies);
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [applyLocationToCustomer]);

  useEffect(() => {
    let cancelled = false;

    async function syncAuth() {
      const session = await fetchCurrentCustomer();
      if (cancelled) {
        return;
      }
      const authenticatedUser = session.authenticated ? session.user : null;
      setAuthUser(authenticatedUser);
      setCheckoutMode(authenticatedUser ? "login" : "guest");
      setAuthReady(true);
    }

    function onAuthUpdated(event) {
      const detail = event?.detail || {};
      if (detail.authenticated) {
        setAuthUser(detail.user || null);
        setCheckoutMode("login");
        setAuthReady(true);
        return;
      }
      setAuthUser(null);
      setCheckoutMode("guest");
      setAuthReady(true);
    }

    syncAuth();
    window.addEventListener(getCustomerAuthUpdatedEventName(), onAuthUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener(getCustomerAuthUpdatedEventName(), onAuthUpdated);
    };
  }, []);

  useEffect(() => {
    if (!authUser) {
      return;
    }

    setCustomer((previous) => ({
      ...previous,
      name: previous.name.trim() ? previous.name : authUser.name || previous.name,
      email: previous.email.trim() ? previous.email : authUser.email || previous.email,
      phone: previous.phone.trim() ? previous.phone : authUser.phone || previous.phone,
    }));
  }, [authUser]);

  useEffect(() => {
    if (!authUser) {
      return;
    }

    let cancelled = false;

    async function syncCheckoutProfile() {
      try {
        const response = await fetch("/api/account/checkout-profile", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (cancelled || !response.ok || !data?.profile) {
          return;
        }

        const profile = data.profile || {};
        setCustomer((previous) => {
          const nextPincode = normalizePincode(previous.pincode)
            ? previous.pincode
            : profile.pincode || previous.pincode;
          return {
            ...previous,
            name: previous.name.trim() ? previous.name : profile.name || previous.name,
            email: previous.email.trim() ? previous.email : profile.email || previous.email,
            phone: previous.phone.trim() ? previous.phone : profile.phone || previous.phone,
            address: previous.address.trim() ? previous.address : profile.address || previous.address,
            city: previous.city.trim() ? previous.city : profile.city || previous.city,
            pincode: nextPincode,
          };
        });

        const profilePincode = normalizePincode(profile.pincode);
        if (profilePincode && profile.city) {
          const saved = saveLocationToCookies({
            city: profile.city,
            pincode: profilePincode,
            locationSource: LOCATION_SOURCE.manual,
          });
          if (!cancelled && saved) {
            setLocationSource(saved.locationSource || LOCATION_SOURCE.manual);
          }
        }
      } catch {
        // Best effort only.
      }
    }

    syncCheckoutProfile();

    return () => {
      cancelled = true;
    };
  }, [authUser]);

  const subtotal = useMemo(
    () => items.reduce((total, item) => total + (Number(item.price) || 0) * item.quantity, 0),
    [items],
  );

  const normalizedPincode = useMemo(() => normalizePincode(customer.pincode), [customer.pincode]);
  const hasValidPincode = Boolean(normalizedPincode);
  const availablePaymentMethods = useMemo(
    () =>
      getAvailablePaymentMethods({
        pincode: normalizedPincode,
        payAfterDeliveryPincodes: checkoutSettings.payAfterDeliveryPincodes,
        phonePeEnabled: checkoutSettings.phonePe?.enabled !== false,
      }),
    [checkoutSettings.payAfterDeliveryPincodes, checkoutSettings.phonePe?.enabled, normalizedPincode],
  );

  const selectedPaymentMethod = useMemo(() => {
    if (!hasValidPincode) {
      return "";
    }
    if (availablePaymentMethods.includes(paymentMethod)) {
      return paymentMethod;
    }
    const offlinePreferredMethod = availablePaymentMethods.find(
      (method) => method === "pay_after_delivery" || method === "cod",
    );
    if (offlinePreferredMethod) {
      return offlinePreferredMethod;
    }
    if (availablePaymentMethods.length > 0) {
      return availablePaymentMethods[0];
    }
    return "";
  }, [availablePaymentMethods, hasValidPincode, paymentMethod]);

  const orderedPaymentMethods = useMemo(() => {
    const weight = {
      pay_after_delivery: 1,
      cod: 2,
      phonepe: 3,
    };
    return [...availablePaymentMethods].sort(
      (left, right) => (weight[left] || 99) - (weight[right] || 99),
    );
  }, [availablePaymentMethods]);

  useEffect(() => {
    if (selectedPaymentMethod !== paymentMethod) {
      setPaymentMethod(selectedPaymentMethod);
    }
  }, [paymentMethod, selectedPaymentMethod]);

  function setField(key, value) {
    setCustomer((previous) => ({ ...previous, [key]: value }));
  }

  function handlePincodeInputChange(value) {
    manualPincodeVersionRef.current += 1;
    setCustomer((previous) => ({ ...previous, pincode: value }));
  }

  useEffect(() => {
    const normalizedManualPincode = normalizePincode(customer.pincode);
    if (!normalizedManualPincode || manualPincodeVersionRef.current === 0) {
      return;
    }
    if (lastManualPincodeRef.current === normalizedManualPincode) {
      return;
    }

    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      const cityFromPincode = await fetchCityFromPincode(normalizedManualPincode);
      if (cancelled) {
        return;
      }

      let cookieCity = cityFromPincode;
      setCustomer((previous) => {
        if (normalizePincode(previous.pincode) !== normalizedManualPincode) {
          return previous;
        }

        const nextCity = cityFromPincode || previous.city;
        cookieCity = nextCity;
        return {
          ...previous,
          city: nextCity,
        };
      });

      if (cookieCity) {
        const saved = saveLocationToCookies({
          city: cookieCity,
          pincode: normalizedManualPincode,
          locationSource: LOCATION_SOURCE.manual,
        });
        if (saved) {
          setLocationSource(saved.locationSource);
        }
      }

      lastManualPincodeRef.current = normalizedManualPincode;
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [customer.pincode]);

  function changeQuantity(index, nextQuantity) {
    const result = updateCartItemQuantity(index, nextQuantity);
    if (!result.success) {
      return;
    }
    setItems(result.items || []);
  }

  function deleteItem(index) {
    const result = removeCartItem(index);
    if (!result.success) {
      return;
    }
    setItems(result.items || []);
  }

  function validateCustomer() {
    if (!customer.name.trim()) {
      return "Name is required.";
    }
    if (!customer.email.trim()) {
      return "Email is required.";
    }
    if (!isValidEmail(customer.email)) {
      return "Please enter a valid email address.";
    }
    if (!customer.phone.trim()) {
      return "Phone is required.";
    }
    if (!customer.address.trim()) {
      return "Address is required.";
    }
    if (!customer.city.trim()) {
      return "City is required.";
    }
    if (!normalizePincode(customer.pincode)) {
      return "Please enter a valid 6 digit pincode.";
    }
    if (!selectedPaymentMethod) {
      return "Please select a payment method.";
    }
    return "";
  }

  function buildPlaceOrderButtonText() {
    if (checkoutMode === "login" && !authUser) {
      return "Login / Create Account";
    }
    if (!hasValidPincode) {
      return "Enter Pincode to Continue";
    }
    if (selectedPaymentMethod === "phonepe") {
      return "Proceed to PhonePe";
    }
    return "Place Order";
  }

  async function submitOrder() {
    setError("");
    setSuccess("");

    if (items.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    const validationMessage = validateCustomer();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setPlacingOrder(true);
    const trackingContext = getVisitorTrackingContext();

    try {
      const recaptchaToken = await executeRecaptcha("checkout_order_submit");
      const payload = {
        products: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          selectedVariation:
            item.selectedVariation && Object.keys(item.selectedVariation).length > 0
              ? item.selectedVariation
              : undefined,
        })),
        customerDetails: {
          name: customer.name.trim(),
          email: customer.email.trim(),
          phone: customer.phone.trim(),
          address: customer.address.trim(),
          city: customer.city.trim(),
          pincode: normalizePincode(customer.pincode),
        },
        paymentMethod: selectedPaymentMethod,
        createAccount: authUser ? false : createAccount,
        rfid: ensureRfidCookie(),
        page_url: typeof window !== "undefined" ? window.location.href : "",
        recaptchaToken,
        location: {
          city: customer.city.trim(),
          pincode: normalizePincode(customer.pincode),
          locationSource,
        },
        tracking: {
          ...(trackingContext?.tracking || {}),
          sessionId: trackingContext?.sessionId || "",
          location: trackingContext?.location || {},
          pageUrl: trackingContext?.pageUrl || "",
          pagePath: trackingContext?.pagePath || "",
        },
      };

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(data?.message || "Failed to place order.");
        return;
      }

      const accountMessage = data?.account?.message ? ` ${data.account.message}` : "";

      clearCart();
      setItems([]);

      if (data?.requiresRedirect && data?.phonePeRedirectUrl) {
        setSuccess(
          `Redirecting to PhonePe. Order Number: ${data.orderNumber}.${accountMessage}`,
        );
        window.location.href = data.phonePeRedirectUrl;
        return;
      }

      setCustomer(EMPTY_CUSTOMER);
      setCreateAccount(false);
      setSuccess(
        `Order placed successfully. Order Number: ${data.orderNumber}. Total: ${formatCurrency(data.totalAmount)}.${accountMessage}`,
      );
    } catch {
      setError("Failed to place order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  function placeOrder() {
    if (checkoutMode === "login" && !authUser) {
      setError("Please login to continue checkout.");
      dispatchCustomerAuthRequired({
        mode: "login",
        intent: "checkout-place-order",
      });
      return;
    }

    submitOrder();
  }

  function renderPaymentMethodNotice() {
    if (selectedPaymentMethod === "pay_after_delivery") {
      return (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3 shadow-sm sm:p-4">
          <div>
            <p className="text-sm font-bold text-amber-900">Pay After Delivery – 100% Risk-Free Purchase</p>
            <p className="mt-1 text-xs text-amber-900">
                No advance payment required. <strong>Pay only after complete satisfaction.</strong>
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">How It Works</p>
            <ul className="space-y-2 text-xs leading-5 text-amber-900">
              <li className="flex items-start gap-2">
                <span aria-hidden="true">1.</span>
                <span>✔ Place your order online</span>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true">2.</span>
                <span>✔ Our technical expert visits your location</span>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true">3.</span>
                <span>✔ Check the laptop properly</span>
              </li>
              <li className="flex items-start gap-2">
                <span aria-hidden="true">4.</span>
                <span>
                  <strong>Pay only if you are fully satisfied</strong>
                </span>
              </li>
            </ul>
          </div>

          <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
            <li>No Advance Payment</li>
            <li>20 Days Return & Replacement</li>
            <li>Trusted by 1 Lakh+ Customers All Over India</li>
          </ul>

          <p className="rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white">
            Your satisfaction comes first - Pay only when you are happy.
          </p>
        </div>
      );
    }

    if (selectedPaymentMethod === "cod") {
      return null;
    }

    return (
      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        You will be redirected to PhonePe secure payment page to complete this order.
      </p>
    );
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-12 pt-24 md:pt-28">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-slate-900">Secure Checkout – Order with Confidence</h1>
        <p className="mt-1 text-sm text-slate-600">
          Trusted by 1 lakh plus customers | Easy Returns | Warranty Included
        </p>
      </div>

      {error ? (
        <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      {items.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-base text-slate-700">Cart is empty.</p>
          <Link
            href="/"
            className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Continue Shopping
          </Link>
        </section>
      ) : (
        <div className="grid gap-6 lg:items-start lg:grid-cols-[1.5fr_1fr]">
          <section className="space-y-4 lg:sticky lg:top-[104px] lg:self-start">
            {items.map((item, index) => {
              const variation = buildVariationLabel(item.selectedVariation);
              return (
                <article
                  key={`${item.productId}-${item.variationKey || "base"}-${index}`}
                  className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[120px_1fr]"
                >
                  <div className="h-28 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    {item.image ? (
                      <img src={item.image} alt={item.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="h-full w-full bg-slate-100" />
                    )}
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">{item.title}</h2>
                        {variation ? <p className="text-sm text-slate-600">{variation}</p> : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteItem(index)}
                        className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-base font-bold text-slate-900">{formatCurrency(item.price)}</p>
                      <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300">
                        <button
                          type="button"
                          onClick={() => changeQuantity(index, item.quantity - 1)}
                          className="h-9 w-9 text-base font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(event) => changeQuantity(index, event.target.value)}
                          className="h-9 w-14 border-x border-slate-300 text-center text-sm font-semibold text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => changeQuantity(index, item.quantity + 1)}
                          className="h-9 w-9 text-base font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">Order Summary</h3>
              <div className="mt-4 space-y-2 text-sm text-slate-700">
                <div className="flex items-center justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Shipping</span>
                  <span className="font-semibold text-emerald-700">Free</span>
                </div>
                <div className="border-t border-slate-200 pt-2 text-base">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">Order Total</span>
                    <span className="font-bold text-slate-900">{formatCurrency(subtotal)}</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">Customer Details</h3>
              <div className="mt-4 space-y-3">
                {!authUser && authReady ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs text-amber-900">
                      Choose checkout mode: Login for saved details, or continue as guest.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutMode("login");
                          dispatchCustomerAuthRequired({
                            mode: "login",
                            intent: "checkout-place-order",
                          });
                        }}
                        className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                          checkoutMode === "login"
                            ? "border-amber-400 bg-amber-100 text-amber-900"
                            : "border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                        }`}
                      >
                        Login / Create Account
                      </button>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">OR</span>
                      <button
                        type="button"
                        onClick={() => setCheckoutMode("guest")}
                        className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                          checkoutMode === "guest"
                            ? "border-slate-400 bg-slate-200 text-slate-900"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        Guest Checkout
                      </button>
                    </div>
                  </div>
                ) : null}

                {authUser ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    Logged in as {authUser.email || authUser.phone || authUser.name || "Customer"}.
                    Saved details are prefilled where available.
                  </p>
                ) : null}

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Step 1: Share Location or Enter Pincode
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={customer.pincode}
                      onChange={(event) => handlePincodeInputChange(event.target.value)}
                      placeholder="Pincode"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 sm:flex-1"
                    />
                    <span className="self-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">OR</span>
                    <button
                      type="button"
                      onClick={requestExactGpsLocation}
                      disabled={locationPromptState === "requesting"}
                      className="rounded-md border border-amber-300 bg-white px-3 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 sm:whitespace-nowrap"
                    >
                      {locationPromptState === "requesting" ? "Checking..." : "Share Your Location"}
                    </button>
                  </div>
                  {!hasValidPincode ? (
                    <p className="mt-2 text-xs text-slate-500">
                      You can share location or enter valid 6 digit pincode to load payment options.
                    </p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-slate-500">
                    {locationPromptState === "denied"
                      ? "Exact location denied, continuing with pincode and network location."
                      : "Location share is optional. Pincode entry also works."}
                  </p>
                </div>

                <input
                  type="text"
                  value={customer.name}
                  onChange={(event) => setField("name", event.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
                <input
                  type="email"
                  value={customer.email}
                  onChange={(event) => setField("email", event.target.value)}
                  placeholder="Email"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
                <input
                  type="text"
                  value={customer.phone}
                  onChange={(event) => setField("phone", event.target.value)}
                  placeholder="Phone"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
                <textarea
                  rows={3}
                  value={customer.address}
                  onChange={(event) => setField("address", event.target.value)}
                  placeholder="Address"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customer.city}
                    onChange={(event) => setField("city", event.target.value)}
                    placeholder="City"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>

                {hasValidPincode ? <DeliveryPromiseCard pincode={customer.pincode} /> : null}

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-sm font-semibold text-slate-900">Step 2: Choose Payment Method</p>
                  {settingsLoading ? (
                    <p className="text-xs text-slate-500">Loading payment methods...</p>
                  ) : null}
                  {!hasValidPincode ? (
                    <p className="text-xs text-slate-500">
                      Please enter valid pincode first.
                    </p>
                  ) : null}
                  {hasValidPincode ? (
                    <>
                      <div className="space-y-2">
                        {orderedPaymentMethods.map((method) => (
                          <label
                            key={method}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                              selectedPaymentMethod === method
                                ? "border-[#0B3C5D] bg-[#0B3C5D]/5 text-[#0B3C5D]"
                                : "border-slate-300 bg-white text-slate-700"
                            }`}
                          >
                            <input
                              type="radio"
                              name="paymentMethod"
                              checked={selectedPaymentMethod === method}
                              onChange={() => setPaymentMethod(method)}
                            />
                            <span className="font-medium">{getPaymentMethodLabel(method)}</span>
                            {method === "pay_after_delivery" ? (
                              <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-900">
                                Recommended
                              </span>
                            ) : null}
                          </label>
                        ))}
                      </div>
                      {selectedPaymentMethod ? (
                        renderPaymentMethodNotice()
                      ) : (
                        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                          No payment method available for current details.
                        </p>
                      )}
                    </>
                  ) : null}
                </div>

                {!authUser && checkoutMode === "guest" ? (
                  <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={createAccount}
                      onChange={(event) => setCreateAccount(event.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Create my account and send random password on email.
                    </span>
                  </label>
                ) : null}

                <button
                  type="button"
                  onClick={placeOrder}
                  disabled={placingOrder || !hasValidPincode}
                  className="w-full rounded-lg bg-[#ead585] px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:opacity-60"
                >
                  {placingOrder ? "Processing..." : buildPlaceOrderButtonText()}
                </button>
              </div>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
