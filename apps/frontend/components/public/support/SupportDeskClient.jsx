"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fetchFormConfiguration,
  getDefaultFormConfiguration,
} from "@/utils/formConfigurationClient";
import { executeRecaptcha, preloadRecaptcha } from "@/utils/recaptchaClient";
import {
  SUPPORT_CITIES_BY_STATE,
  SUPPORT_STATE_OPTIONS,
} from "@/config/support-location-options";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizePincode(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 6 ? digits : "";
}

function uniqueOptions(values) {
  return [...new Set(values.map((item) => normalizeText(item)).filter(Boolean))];
}

async function fetchLocationFromPincode(pincode) {
  const normalizedPincode = normalizePincode(pincode);
  if (!normalizedPincode) {
    return null;
  }

  try {
    const response = await fetch(`/api/location/pincode?pincode=${encodeURIComponent(normalizedPincode)}`, {
      method: "GET",
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    const payload = await response.json().catch(() => ({}));
    if (!payload?.success) {
      return null;
    }
    return {
      city: normalizeText(payload.city),
      state: normalizeText(payload.state),
    };
  } catch {
    return null;
  }
}

function toDateText(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusLabel(status) {
  const normalized = normalizeText(status).toLowerCase();
  if (normalized === "pending_customer") {
    return "Pending Customer";
  }
  if (normalized === "pending_agent") {
    return "Pending Agent";
  }
  if (!normalized) {
    return "New";
  }
  return normalized.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function getStatusBadgeClass(status) {
  const normalized = normalizeText(status).toLowerCase();
  if (normalized === "closed") {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  if (normalized === "resolved") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (normalized === "pending_customer" || normalized === "pending_agent") {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function getFieldConfig(formConfig, key) {
  return (formConfig?.fields || []).find((field) => field.key === key) || null;
}

/**
 * Sends a captcha-protected request, minting a fresh token once more if the
 * server says the first one was stale. A ticket with attachments can take
 * longer to upload than the two minutes a token stays valid, and the visitor
 * should not have to retype the form because of that.
 */
async function submitWithCaptcha(action, sendRequest) {
  let result = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const recaptchaToken = await executeRecaptcha(action);
    const response = await sendRequest(recaptchaToken);
    const payload = await response.json().catch(() => ({}));
    result = { response, payload };

    if (payload?.code !== "captcha_verification_failed" || payload?.retryable !== true) {
      break;
    }
  }

  return result;
}

const INITIAL_RAISE_FORM = {
  name: "",
  email: "",
  mobile: "",
  company: "",
  city: "",
  state: "",
  pincode: "",
  address: "",
  subject: "",
  issueCategory: "",
  orderNumber: "",
  priority: "medium",
  description: "",
};

const INITIAL_TRACK_FORM = {
  ticketNumber: "",
  email: "",
};

const INITIAL_REPLY_FORM = {
  name: "",
  message: "",
};

export default function SupportDeskClient({ supportSettings, supportPhone, supportEmail }) {
  const [activeTab, setActiveTab] = useState("raise");
  const [settings] = useState(supportSettings);
  const [formConfigs, setFormConfigs] = useState(() => ({
    raise: getDefaultFormConfiguration("support-ticket-form"),
    track: getDefaultFormConfiguration("support-track-form"),
    reply: getDefaultFormConfiguration("support-reply-form"),
  }));

  const issueCategories = useMemo(() => {
    return Array.isArray(settings?.issueCategories) ? settings.issueCategories : [];
  }, [settings]);
  const raiseConfig = formConfigs.raise;
  const trackConfig = formConfigs.track;
  const replyConfig = formConfigs.reply;

  const [raiseForm, setRaiseForm] = useState({
    ...INITIAL_RAISE_FORM,
    issueCategory: issueCategories[0]?.value || "other-support",
  });
  const [raiseAttachments, setRaiseAttachments] = useState([]);
  const [submittingRaise, setSubmittingRaise] = useState(false);
  const [raiseError, setRaiseError] = useState("");
  const [raiseSuccess, setRaiseSuccess] = useState("");
  const [createdTicket, setCreatedTicket] = useState(null);
  const [pincodeLookupStatus, setPincodeLookupStatus] = useState("");

  const [trackForm, setTrackForm] = useState(INITIAL_TRACK_FORM);
  const [trackingError, setTrackingError] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedTicket, setTrackedTicket] = useState(null);

  const [replyForm, setReplyForm] = useState(INITIAL_REPLY_FORM);
  const [replyAttachments, setReplyAttachments] = useState([]);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [closingTicket, setClosingTicket] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [replySuccess, setReplySuccess] = useState("");

  useEffect(() => {
    // Warm reCAPTCHA up while the visitor fills the form. v3 scores on what it
    // observes during the visit, so loading it only at submit time makes real
    // people look like bots.
    preloadRecaptcha();
  }, []);

  useEffect(() => {
    let active = true;

    async function loadConfigs() {
      const [raise, track, reply] = await Promise.all([
        fetchFormConfiguration("support-ticket-form"),
        fetchFormConfiguration("support-track-form"),
        fetchFormConfiguration("support-reply-form"),
      ]);

      if (!active) {
        return;
      }

      setFormConfigs({ raise, track, reply });
    }

    loadConfigs();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const normalizedPincode = normalizePincode(raiseForm.pincode);
    if (!normalizedPincode) {
      setPincodeLookupStatus("");
      return;
    }

    let cancelled = false;
    setPincodeLookupStatus("Checking pincode...");
    const timeout = window.setTimeout(async () => {
      const location = await fetchLocationFromPincode(normalizedPincode);
      if (cancelled) {
        return;
      }
      if (!location?.city || !location?.state) {
        setPincodeLookupStatus("Could not auto-fill city and state for this pincode.");
        return;
      }
      setRaiseForm((previous) => {
        if (normalizePincode(previous.pincode) !== normalizedPincode) {
          return previous;
        }
        return {
          ...previous,
          state: location.state,
          city: location.city,
        };
      });
      setPincodeLookupStatus("City and state auto-filled from pincode.");
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [raiseForm.pincode]);

  const raiseCityOptions = useMemo(() => {
    return uniqueOptions([
      ...(SUPPORT_CITIES_BY_STATE[raiseForm.state] || []),
      raiseForm.city,
    ]);
  }, [raiseForm.city, raiseForm.state]);

  function resetRaiseForm() {
    setRaiseForm({
      ...INITIAL_RAISE_FORM,
      issueCategory: issueCategories[0]?.value || "other-support",
    });
    setRaiseAttachments([]);
    setPincodeLookupStatus("");
  }

  async function handleRaiseTicket(event) {
    event.preventDefault();
    setRaiseError("");
    setRaiseSuccess("");
    setCreatedTicket(null);
    setSubmittingRaise(true);

    try {
      const { response, payload } = await submitWithCaptcha(
        "support_ticket_create",
        (recaptchaToken) => {
          const formData = new FormData();
          Object.entries(raiseForm).forEach(([key, value]) => {
            formData.append(key, normalizeText(value));
          });

          if (typeof window !== "undefined") {
            formData.append("pageUrl", window.location.href);
          }

          raiseAttachments.forEach((file) => formData.append("attachments", file));
          formData.append("recaptchaToken", recaptchaToken);

          return fetch("/api/support/tickets", {
            method: "POST",
            body: formData,
          });
        },
      );

      if (!response.ok || !payload?.success) {
        setRaiseError(payload?.message || "Failed to create support ticket.");
        return;
      }

      const ticket = payload.ticket || null;
      setCreatedTicket(ticket);
      setRaiseSuccess(
        ticket?.ticketNumber
          ? `Ticket ${ticket.ticketNumber} created successfully.`
          : raiseConfig?.successMessage || "Support ticket created successfully.",
      );

      setTrackForm({
        ticketNumber: ticket?.ticketNumber || "",
        email: ticket?.customer?.email || raiseForm.email,
      });
      setTrackedTicket(ticket);
      setActiveTab("track");
      resetRaiseForm();
    } catch {
      setRaiseError("Failed to create support ticket.");
    } finally {
      setSubmittingRaise(false);
    }
  }

  async function handleTrackTicket(event) {
    event.preventDefault();
    setTrackingError("");
    setTrackingLoading(true);
    setReplyError("");
    setReplySuccess("");

    try {
      const params = new URLSearchParams();
      params.set("ticketNumber", normalizeText(trackForm.ticketNumber));
      params.set("email", normalizeText(trackForm.email));
      const response = await fetch(`/api/support/tickets?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setTrackingError(payload?.message || "Ticket not found.");
        setTrackedTicket(null);
        return;
      }

      setTrackedTicket(payload.ticket || null);
      setReplyForm((previous) => ({
        ...previous,
        name: previous.name || payload?.ticket?.customer?.name || "",
      }));
    } catch {
      setTrackingError("Failed to load ticket details.");
      setTrackedTicket(null);
    } finally {
      setTrackingLoading(false);
    }
  }

  async function handleReply(event) {
    event.preventDefault();
    if (!trackedTicket?.ticketNumber) {
      return;
    }

    setReplyError("");
    setReplySuccess("");
    setSubmittingReply(true);

    try {
      const { response, payload } = await submitWithCaptcha(
        "support_ticket_reply",
        (recaptchaToken) => {
          const formData = new FormData();
          formData.append("ticketNumber", trackedTicket.ticketNumber);
          formData.append("email", trackForm.email);
          formData.append("name", normalizeText(replyForm.name));
          formData.append("message", normalizeText(replyForm.message));
          replyAttachments.forEach((file) => formData.append("attachments", file));
          formData.append("recaptchaToken", recaptchaToken);

          return fetch("/api/support/tickets/reply", {
            method: "POST",
            body: formData,
          });
        },
      );
      if (!response.ok || !payload?.success) {
        setReplyError(payload?.message || "Failed to submit reply.");
        return;
      }

      setTrackedTicket(payload.ticket || trackedTicket);
      setReplyForm(INITIAL_REPLY_FORM);
      setReplyAttachments([]);
      setReplySuccess("Reply submitted successfully.");
    } catch {
      setReplyError("Failed to submit reply.");
    } finally {
      setSubmittingReply(false);
    }
  }

  async function handleCloseTicket() {
    if (!trackedTicket?.ticketNumber || closingTicket) {
      return;
    }

    setReplyError("");
    setReplySuccess("");
    setClosingTicket(true);

    try {
      const { response, payload } = await submitWithCaptcha(
        "support_ticket_close",
        (recaptchaToken) =>
          fetch("/api/support/tickets/close", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ticketNumber: trackedTicket.ticketNumber,
              email: normalizeText(trackForm.email),
              name: normalizeText(replyForm.name || trackedTicket?.customer?.name),
              recaptchaToken,
            }),
          }),
      );
      if (!response.ok || !payload?.success) {
        setReplyError(payload?.message || "Failed to close ticket.");
        return;
      }

      setTrackedTicket(payload.ticket || trackedTicket);
      setReplySuccess(payload?.message || "Ticket closed successfully.");
    } catch {
      setReplyError("Failed to close ticket.");
    } finally {
      setClosingTicket(false);
    }
  }

  const maxAttachmentsPerTicket = Math.max(1, Number(settings?.maxAttachmentsPerTicket) || 3);
  const maxAttachmentSizeMb = Math.max(1, Number(settings?.maxAttachmentSizeMb) || 5);

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => setActiveTab("raise")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "raise"
                ? "bg-[#ead585] text-slate-900"
                : "border border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Raise Ticket
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("track")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === "track"
                ? "bg-[#ead585] text-slate-900"
                : "border border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Track Ticket
          </button>
        </div>

        {activeTab === "raise" ? (
          <form onSubmit={handleRaiseTicket} className="space-y-4 p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">
              {raiseConfig?.content?.heading || "Create Support Ticket"}
            </h2>
            <p className="text-sm text-slate-600">
              {raiseConfig?.content?.description ||
                "Share your issue and our support team will respond quickly with a ticket update."}
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {getFieldConfig(raiseConfig, "name")?.label || "Full Name"}
                </span>
                <input
                  required
                  value={raiseForm.name}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, name: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder={getFieldConfig(raiseConfig, "name")?.placeholder || "Enter full name"}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {getFieldConfig(raiseConfig, "email")?.label || "Email"}
                </span>
                <input
                  type="email"
                  required
                  value={raiseForm.email}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, email: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder={getFieldConfig(raiseConfig, "email")?.placeholder || "name@company.com"}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {getFieldConfig(raiseConfig, "mobile")?.label || "Mobile Number"}
                </span>
                <input
                  required
                  value={raiseForm.mobile}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, mobile: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder={
                    getFieldConfig(raiseConfig, "mobile")?.placeholder || "10 digit mobile number"
                  }
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {getFieldConfig(raiseConfig, "company")?.label || "Company (Optional)"}
                </span>
                <input
                  value={raiseForm.company}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, company: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder={getFieldConfig(raiseConfig, "company")?.placeholder || "Company name"}
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pincode</span>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={raiseForm.pincode}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, pincode: event.target.value.replace(/\D/g, "") }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="6 digit pincode"
                />
                {pincodeLookupStatus ? <p className="text-xs text-slate-500">{pincodeLookupStatus}</p> : null}
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">State</span>
                <select
                  required
                  value={raiseForm.state}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({
                      ...previous,
                      state: event.target.value,
                      city: "",
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select state</option>
                  {uniqueOptions([...SUPPORT_STATE_OPTIONS, raiseForm.state]).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">City</span>
                <select
                  required
                  value={raiseForm.city}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, city: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  disabled={!raiseForm.state}
                >
                  <option value="">{raiseForm.state ? "Select city" : "Select state first"}</option>
                  {raiseCityOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Address</span>
              <textarea
                required
                rows={3}
                value={raiseForm.address}
                onChange={(event) =>
                  setRaiseForm((previous) => ({ ...previous, address: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Enter complete address"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {getFieldConfig(raiseConfig, "subject")?.label || "Subject"}
              </span>
              <input
                required
                value={raiseForm.subject}
                onChange={(event) =>
                  setRaiseForm((previous) => ({ ...previous, subject: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder={
                  getFieldConfig(raiseConfig, "subject")?.placeholder ||
                  "Briefly describe your issue"
                }
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {getFieldConfig(raiseConfig, "issue_category")?.label || "Issue Category"}
                </span>
                <select
                  value={raiseForm.issueCategory}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, issueCategory: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {issueCategories.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {getFieldConfig(raiseConfig, "priority")?.label || "Priority"}
                </span>
                <select
                  value={raiseForm.priority}
                  onChange={(event) =>
                    setRaiseForm((previous) => ({ ...previous, priority: event.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
            </div>

            <label className="space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {getFieldConfig(raiseConfig, "order_number")?.label || "Order Number (Optional)"}
              </span>
              <input
                value={raiseForm.orderNumber}
                onChange={(event) =>
                  setRaiseForm((previous) => ({ ...previous, orderNumber: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder={
                  getFieldConfig(raiseConfig, "order_number")?.placeholder || "e.g. LEX-ORD-10291"
                }
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {getFieldConfig(raiseConfig, "description")?.label || "Issue Description"}
              </span>
              <textarea
                required
                rows={5}
                value={raiseForm.description}
                onChange={(event) =>
                  setRaiseForm((previous) => ({ ...previous, description: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder={
                  getFieldConfig(raiseConfig, "description")?.placeholder ||
                  "Share complete issue details for faster resolution"
                }
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Attachments (Optional)
              </span>
              <input
                type="file"
                multiple
                onChange={(event) => setRaiseAttachments(Array.from(event.target.files || []).slice(0, maxAttachmentsPerTicket))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="text-xs text-slate-500">
                Max {maxAttachmentsPerTicket} files, up to {maxAttachmentSizeMb}MB each.
              </p>
            </label>

            {raiseError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {raiseError}
              </p>
            ) : null}
            {raiseSuccess ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {raiseSuccess}
              </p>
            ) : null}
            {createdTicket?.ticketNumber ? (
              <p className="text-sm font-medium text-slate-700">
                Ticket ID: <span className="rounded bg-slate-100 px-2 py-1">{createdTicket.ticketNumber}</span>
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submittingRaise}
              className="inline-flex h-11 items-center rounded-lg bg-[#ead585] px-5 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:opacity-60"
            >
              {submittingRaise
                ? raiseConfig?.submittingLabel || "Submitting..."
                : raiseConfig?.submitLabel || "Submit Support Ticket"}
            </button>
          </form>
        ) : (
          <div className="space-y-4 p-4 sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">
              {trackConfig?.content?.heading || "Track Existing Ticket"}
            </h2>
            <form onSubmit={handleTrackTicket} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <input
                required
                value={trackForm.ticketNumber}
                onChange={(event) =>
                  setTrackForm((previous) => ({ ...previous, ticketNumber: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder={
                  getFieldConfig(trackConfig, "ticket_number")?.label || "Ticket Number (e.g. LEX-2442)"
                }
              />
              <input
                type="email"
                required
                value={trackForm.email}
                onChange={(event) => setTrackForm((previous) => ({ ...previous, email: event.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder={getFieldConfig(trackConfig, "email")?.label || "Registered email"}
              />
              <button
                type="submit"
                disabled={trackingLoading}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#ead585] px-4 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:opacity-60"
              >
                {trackingLoading
                  ? trackConfig?.submittingLabel || "Loading..."
                  : trackConfig?.submitLabel || "Track"}
              </button>
            </form>

            {trackingError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {trackingError}
              </p>
            ) : null}

            {trackedTicket ? (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{trackedTicket.subject}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Ticket {trackedTicket.ticketNumber} | {toDateText(trackedTicket.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Current Ticket Status
                    </p>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(trackedTicket.status)}`}
                    >
                      {getStatusLabel(trackedTicket.status)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {Array.isArray(trackedTicket.replies) && trackedTicket.replies.length > 0 ? (
                    trackedTicket.replies.map((reply) => (
                      <article
                        key={reply.id || `${reply.authorType}-${reply.createdAt}`}
                        className={`rounded-lg border px-3 py-2 ${
                          reply.authorType === "agent"
                            ? "border-emerald-200 bg-emerald-50/50"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <p className="font-semibold text-slate-700">
                            {reply.authorType === "agent" ? "Support Team" : reply.authorName || "Customer"}
                          </p>
                          <p className="text-slate-500">{toDateText(reply.createdAt)}</p>
                        </div>
                        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">
                          {reply.message}
                        </p>
                        <div className="mt-2 flex items-center justify-end">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(reply.ticketStatus || trackedTicket.status)}`}
                          >
                            Status: {getStatusLabel(reply.ticketStatus || trackedTicket.status)}
                          </span>
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="text-sm text-slate-600">No replies yet.</p>
                  )}
                </div>

                {replyError ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                    {replyError}
                  </p>
                ) : null}
                {replySuccess ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    {replySuccess}
                  </p>
                ) : null}

                {normalizeText(trackedTicket.status).toLowerCase() !== "closed" ? (
                  <form onSubmit={handleReply} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-sm font-semibold text-slate-900">
                      {replyConfig?.content?.heading || "Post a Reply"}
                    </p>
                    <input
                      value={replyForm.name}
                      onChange={(event) =>
                        setReplyForm((previous) => ({ ...previous, name: event.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder={getFieldConfig(replyConfig, "name")?.placeholder || "Your name"}
                    />
                    <textarea
                      required
                      rows={4}
                      value={replyForm.message}
                      onChange={(event) =>
                        setReplyForm((previous) => ({ ...previous, message: event.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder={getFieldConfig(replyConfig, "message")?.placeholder || "Write your update..."}
                    />
                    <input
                      type="file"
                      multiple
                      onChange={(event) =>
                        setReplyAttachments(Array.from(event.target.files || []).slice(0, maxAttachmentsPerTicket))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={submittingReply}
                        className="inline-flex h-10 items-center rounded-lg bg-[#ead585] px-4 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f] disabled:opacity-60"
                      >
                        {submittingReply
                          ? replyConfig?.submittingLabel || "Sending..."
                          : replyConfig?.submitLabel || "Send Reply"}
                      </button>

                      {normalizeText(trackedTicket.status).toLowerCase() === "resolved" ? (
                        <button
                          type="button"
                          onClick={handleCloseTicket}
                          disabled={closingTicket}
                          className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                        >
                          {closingTicket ? "Closing..." : "Close Ticket"}
                        </button>
                      ) : null}
                    </div>
                  </form>
                ) : (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                    This ticket is closed.
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-900">Need Immediate Help?</h3>
          <p className="mt-2 text-sm text-slate-600">
            For urgent service issues, connect with our support team directly.
          </p>
          <div className="mt-4 space-y-2 text-sm">
            <p className="rounded-lg bg-slate-50 px-3 py-2">
              <span className="font-semibold text-slate-800">Phone:</span>{" "}
              {supportPhone || "+91 7303134098"}
            </p>
            <p className="rounded-lg bg-slate-50 px-3 py-2">
              <span className="font-semibold text-slate-800">Email:</span>{" "}
              {supportEmail || "support@laptopex.com"}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-lg font-semibold text-slate-900">Support Flow</h3>
          <ol className="mt-3 space-y-2 text-sm text-slate-600">
            <li>1. Raise a ticket with issue details.</li>
            <li>2. Get your ticket number instantly.</li>
            <li>3. Track status and conversation updates.</li>
            <li>4. Reply anytime from track section.</li>
          </ol>
        </div>
      </aside>
    </section>
  );
}
