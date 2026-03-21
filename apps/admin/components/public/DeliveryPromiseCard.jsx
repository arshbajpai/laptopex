"use client";

import { useEffect, useMemo, useState } from "react";
import { normalizePincode } from "@/utils/checkoutRules";

const IST_TIMEZONE = "Asia/Kolkata";
const DELIVERY_CUTOFF_HOUR = 12;
const EXPRESS_PINCODE_PREFIXES = ["110", "121", "122", "201", "560"];
const IST_TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: IST_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function getIstTimeParts(now = new Date()) {
  const parts = IST_TIME_FORMATTER.formatToParts(now);
  const map = {};
  parts.forEach((part) => {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  });

  return {
    hour: Number(map.hour) || 0,
    minute: Number(map.minute) || 0,
    second: Number(map.second) || 0,
  };
}

function formatCountdown(totalSeconds) {
  const safeSeconds = Math.max(0, Number(totalSeconds) || 0);
  const hours = String(Math.floor(safeSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((safeSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(safeSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function getCutoffState(now = new Date()) {
  const { hour, minute, second } = getIstTimeParts(now);
  const elapsedSeconds = hour * 3600 + minute * 60 + second;
  const cutoffSeconds = DELIVERY_CUTOFF_HOUR * 3600;
  const beforeCutoff = elapsedSeconds < cutoffSeconds;
  const remainingSeconds = beforeCutoff
    ? cutoffSeconds - elapsedSeconds
    : 24 * 3600 - elapsedSeconds + cutoffSeconds;

  return {
    beforeCutoff,
    countdown: formatCountdown(remainingSeconds),
  };
}

function isExpressEligiblePincode(pincode) {
  const normalized = normalizePincode(pincode);
  if (!normalized) {
    return false;
  }
  return EXPRESS_PINCODE_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export default function DeliveryPromiseCard({ pincode = "", className = "" }) {
  const normalizedPincode = useMemo(() => normalizePincode(pincode), [pincode]);
  const expressEligible = useMemo(
    () => isExpressEligiblePincode(normalizedPincode),
    [normalizedPincode],
  );

  const [mounted, setMounted] = useState(false);
  const [beforeCutoff, setBeforeCutoff] = useState(true);
  const [countdown, setCountdown] = useState("--:--:--");

  useEffect(() => {
    setMounted(true);

    function tick() {
      const state = getCutoffState(new Date());
      setBeforeCutoff(state.beforeCutoff);
      setCountdown(state.countdown);
    }

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const resolvedCountdown = mounted ? countdown : "--:--:--";

  if (!normalizedPincode) {
    return null;
  }

  const containerClassName = `rounded-xl border border-sky-200 bg-[#eef6ff] px-3 py-3 sm:px-4 ${className}`.trim();

  if (!expressEligible) {
    return (
      <div className={containerClassName}>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-900">
          Delivery Promise
        </p>
        <p className="mt-1 text-base font-bold text-sky-900">3 to 5 Working Days</p>
        <p className="mt-1 text-xs text-sky-800">
          After order confirmation, our executive will personally update you with the exact
          delivery timeline.
        </p>
        <p className="mt-1 text-xs text-sky-800">
          For your convenience, you can also track your order status from your dashboard anytime.
        </p>
      </div>
    );
  }

  return (
    <div className={containerClassName}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-900">
          Delivery Promise
        </p>
        <span className="rounded-full border border-sky-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-sky-900">
          ⚡ Fast Delivery Available
        </span>
      </div>

      {beforeCutoff ? (
        <>
          <p className="mt-1 text-base font-bold text-sky-900">Same Day Delivery 🚀</p>
          <p className="mt-1 text-xs text-sky-800">
            Order within{" "}
            <strong className="rounded bg-orange-100 px-1 py-0.5 text-orange-700 motion-safe:animate-pulse">
              {resolvedCountdown}
            </strong>{" "}
            to get delivery today.
          </p>
          <p className="mt-1 text-xs text-sky-800">
            Available for Delhi NCR & Bangalore orders placed before 12 PM.
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-base font-bold text-sky-900">Next Day Delivery 🚚</p>
          <p className="mt-1 text-xs text-sky-800">
            Cut-off time passed. Orders will be delivered next day.
          </p>
          <p className="mt-1 text-xs text-sky-800">
            Order now and get fast delivery on the next working day.
          </p>
          <p className="mt-1 text-xs text-sky-800">
            Next same-day cut-off in{" "}
            <strong className="rounded bg-orange-100 px-1 py-0.5 text-orange-700 motion-safe:animate-pulse">
              {resolvedCountdown}
            </strong>
            .
          </p>
        </>
      )}

      <p className="mt-2 rounded-lg border border-sky-300 bg-white/70 px-2.5 py-2 text-xs text-sky-900">
        After placing your order, our delivery team will confirm the exact delivery time after
        coordinating with you.
      </p>
    </div>
  );
}
