"use client";

import { useEffect, useMemo, useState } from "react";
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
  const [paymentMethod, setPaymentMethod] = useState("phonepe");
  const [createAccount, setCreateAccount] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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
    if (availablePaymentMethods.length > 0) {
      return availablePaymentMethods[0];
    }
    return "";
  }, [availablePaymentMethods, hasValidPincode, paymentMethod]);

  useEffect(() => {
    if (selectedPaymentMethod !== paymentMethod) {
      setPaymentMethod(selectedPaymentMethod);
    }
  }, [paymentMethod, selectedPaymentMethod]);

  const payableNowPreview = useMemo(() => {
    if (!hasValidPincode) {
      return 0;
    }
    if (selectedPaymentMethod === "phonepe") {
      return subtotal;
    }
    if (selectedPaymentMethod === "cod") {
      return Number(checkoutSettings.codConfirmationFee) || 0;
    }
    return 0;
  }, [checkoutSettings.codConfirmationFee, hasValidPincode, selectedPaymentMethod, subtotal]);

  function setField(key, value) {
    setCustomer((previous) => ({ ...previous, [key]: value }));
  }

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
    if (!hasValidPincode) {
      return "Enter Pincode to Continue";
    }
    if (selectedPaymentMethod === "phonepe") {
      return "Proceed to PhonePe";
    }
    return "Place Order";
  }

  async function placeOrder() {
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
      createAccount,
    };

    try {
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

  function renderPaymentMethodNotice() {
    if (selectedPaymentMethod === "cod") {
      return checkoutSettings.codMessage;
    }
    if (selectedPaymentMethod === "pay_after_delivery") {
      return checkoutSettings.payAfterDeliveryMessage;
    }
    return "You will be redirected to PhonePe secure payment page to complete this order.";
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-12 pt-24 md:pt-28">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-slate-900">Single Page Checkout</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your selected laptops, choose payment method and place order.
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
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <section className="space-y-4">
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
                {selectedPaymentMethod === "cod" && Number(checkoutSettings.codConfirmationFee) > 0 ? (
                  <div className="flex items-center justify-between">
                    <span>COD Confirmation Fee</span>
                    <span className="font-semibold text-amber-700">
                      {formatCurrency(checkoutSettings.codConfirmationFee)}
                    </span>
                  </div>
                ) : null}
                <div className="border-t border-slate-200 pt-2 text-base">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">Order Total</span>
                    <span className="font-bold text-slate-900">{formatCurrency(subtotal)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-medium text-slate-700">Payable Now</span>
                  <span className="font-bold text-[#0B3C5D]">
                    {formatCurrency(payableNowPreview)}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-900">Customer Details</h3>
              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Step 1: Enter Delivery Pincode
                  </p>
                  <input
                    type="text"
                    value={customer.pincode}
                    onChange={(event) => setField("pincode", event.target.value)}
                    placeholder="Pincode"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                  {!hasValidPincode ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Payment options will appear after valid 6 digit pincode.
                    </p>
                  ) : null}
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
                        {availablePaymentMethods.map((method) => (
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
                          </label>
                        ))}
                      </div>
                      {selectedPaymentMethod ? (
                        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                          {renderPaymentMethodNotice()}
                        </p>
                      ) : (
                        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                          No payment method available for current details.
                        </p>
                      )}
                    </>
                  ) : null}
                </div>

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

                <button
                  type="button"
                  onClick={placeOrder}
                  disabled={placingOrder || !hasValidPincode}
                  className="w-full rounded-lg bg-[#0B3C5D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#082d45] disabled:opacity-60"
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
