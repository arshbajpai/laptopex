"use client";

import { useState } from "react";
import { getAvailablePaymentMethods, getPaymentMethodLabel } from "@/utils/checkoutRules";
import s from "./HyderabadLanding.module.css";

// The same postal lookup and payment rules as the cart. Neither verifies courier coverage.
export default function DeliveryPinCheck() {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  async function check(event) {
    event.preventDefault();
    if (busy) return;
    if (!/^[1-9]\d{5}$/.test(pin)) {
      setResult("Enter a six-digit Indian PIN code.");
      return;
    }
    setBusy(true);
    setResult("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const options = { cache: "no-store", signal: controller.signal };
      const [postal, checkout] = await Promise.all([
        fetch("/api/location/pincode?pincode=" + pin, options),
        fetch("/api/settings/checkout", options),
      ]);
      if (postal.status === 404) {
        setResult("We couldn’t find that PIN. Check the digits or ask us to confirm your address.");
        return;
      }
      if (!postal.ok || !checkout.ok) throw new Error("Lookup unavailable");
      const location = await postal.json();
      const { settings } = await checkout.json();
      if (!location.success || !location.city || !location.state || !Array.isArray(settings?.payAfterDeliveryPincodes)) {
        throw new Error("Incomplete lookup");
      }
      const methods = getAvailablePaymentMethods({
        pincode: pin,
        payAfterDeliveryPincodes: settings.payAfterDeliveryPincodes,
        phonePeEnabled: settings.phonePe?.enabled,
      });
      setResult(location.city + ", " + location.state + " · " + methods.map(getPaymentMethodLabel).join(" or ") +
        ". Confirm delivery for your full address at checkout.");
    } catch {
      setResult("PIN lookup is unavailable right now. Try again or request a quote with your PIN.");
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={check} className={s.check} noValidate aria-label="Check payment options by PIN">
      <div>
        <label htmlFor="delivery-pin" className="sr-only">Delivery PIN code</label>
        <input id="delivery-pin" type="text" inputMode="numeric" autoComplete="postal-code"
          maxLength={6} value={pin} placeholder="6-digit PIN code" readOnly={busy}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setResult(""); }} />
        <button type="submit" disabled={busy}>{busy ? "Checking…" : "Check PIN"}</button>
      </div>
      <p role="status" aria-live="polite">{result}</p>
    </form>
  );
}
