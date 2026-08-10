"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import ClientTypeRequiredDialog from "@/components/admin/crm/ClientTypeRequiredDialog";

const FALLBACK_STATUS_OPTIONS = [
  { key: "new", label: "New Lead" },
  { key: "contacted", label: "Contacted" },
  { key: "interested", label: "Interested" },
  { key: "follow_up", label: "Follow Up" },
  { key: "negotiation", label: "Negotiation" },
  { key: "converted", label: "Converted" },
  { key: "not_interested", label: "Not Interested" },
  { key: "lost", label: "Lost" },
];

const FALLBACK_QUALITY_OPTIONS = [
  { key: "hot", label: "Hot Lead" },
  { key: "warm", label: "Warm Lead" },
  { key: "cold", label: "Cold Lead" },
  { key: "spam", label: "Spam" },
];

const FALLBACK_FOLLOW_UP_OPTIONS = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "meeting", label: "Meeting" },
  { value: "demo", label: "Demo" },
  { value: "other", label: "Other" },
];

const FALLBACK_BUDGET_OPTIONS = [
  { key: "budget_not_specified", label: "Budget Not Specified" },
  { key: "below_5k", label: "Below 5K" },
  { key: "5k_to_10k", label: "5K to 10K" },
  { key: "10k_to_15k", label: "10K to 15K" },
  { key: "15k_to_20k", label: "15K to 20K" },
  { key: "20k_to_25k", label: "20K to 25K" },
  { key: "25k_to_30k", label: "25K to 30K" },
  { key: "30k_to_35k", label: "30K to 35K" },
  { key: "35k_to_40k", label: "35K to 40K" },
  { key: "above_40k", label: "Above 40K" },
];

const FALLBACK_CLIENT_TYPE_OPTIONS = [
  { key: "not_specified", label: "Not Specified" },
  { key: "individual", label: "Individual" },
  { key: "corporate", label: "Corporate" },
  { key: "reseller", label: "Reseller" },
];

const FALLBACK_SHORT_NOTE_OPTIONS = [
  { key: "low_budget", label: "Low budget" },
  { key: "want_to_sell_his_laptop", label: "Want to sell his laptop" },
  { key: "want_mac_m1_m2", label: "Want Mac M1 m2" },
];

const FALLBACK_LOST_REASON_OPTIONS = [
  { key: "low_budget", label: "Low budget" },
  { key: "purchased_elsewhere", label: "Purchased elsewhere" },
  { key: "not_interested", label: "Not interested" },
];

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeKey(value) {
  const key = normalizeText(value).toLowerCase().replace(/\s+/g, "_");
  return /^[a-z0-9_]{2,80}$/.test(key) ? key : "";
}

function formatDate(value) {
  const text = normalizeText(value);
  if (!text) {
    return "-";
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("en-IN");
}

function toOptionList(raw, fallback) {
  const source = Array.isArray(raw) ? raw : [];
  if (source.length === 0) {
    return fallback;
  }
  return source
    .map((item) => ({
      key: normalizeKey(item?.key),
      label: normalizeText(item?.label) || normalizeText(item?.key),
    }))
    .filter((item) => item.key && item.label);
}

function toggleKeyInList(current, key, checked) {
  const normalizedKey = normalizeKey(key);
  if (!normalizedKey) {
    return Array.isArray(current) ? current : [];
  }
  const source = Array.isArray(current) ? current.map((item) => normalizeKey(item)).filter(Boolean) : [];
  const set = new Set(source);
  if (checked) {
    set.add(normalizedKey);
  } else {
    set.delete(normalizedKey);
  }
  return Array.from(set);
}

const TERMINAL_LEAD_STATUSES = new Set(["lost", "sales_qualified", "converted"]);

function isActiveLeadStatus(status) {
  return !TERMINAL_LEAD_STATUSES.has(normalizeKey(status));
}

function toDatetimeLocalValue(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

function getSuggestedFollowUpDateTime(status) {
  const key = normalizeKey(status);
  const now = new Date();
  const next = new Date(now);

  if (key === "negotiation") {
    next.setDate(next.getDate() + 2);
  } else if (key === "contacted") {
    next.setDate(next.getDate() + 1);
  } else if (key === "not_contacted") {
    next.setHours(next.getHours() + 2, next.getMinutes(), 0, 0);
  } else {
    next.setDate(next.getDate() + 1);
  }

  if (next.getTime() <= now.getTime()) {
    next.setMinutes(next.getMinutes() + 30);
  }

  return toDatetimeLocalValue(next);
}

export default function AdminCrmLeadDetailPage() {
  const params = useParams();
  const leadId = normalizeText(params?.id);
  const followUpActionRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [addingShortNote, setAddingShortNote] = useState(false);
  const [addingLostReason, setAddingLostReason] = useState(false);
  const [loadingPincodeCity, setLoadingPincodeCity] = useState(false);
  const [cancellingFollowUpId, setCancellingFollowUpId] = useState("");
  const [celebrationName, setCelebrationName] = useState("");
  const [toast, setToast] = useState(null);
  const [saveMode, setSaveMode] = useState("normal");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [lead, setLead] = useState(null);
  const [behavior, setBehavior] = useState(null);
  const [permissions, setPermissions] = useState({ canReassign: true });
  const [newShortNoteLabel, setNewShortNoteLabel] = useState("");
  const [newLostReasonLabel, setNewLostReasonLabel] = useState("");
  const [options, setOptions] = useState({
    assignableUsers: [],
    statuses: FALLBACK_STATUS_OPTIONS,
    qualities: FALLBACK_QUALITY_OPTIONS,
    clientTypeOptions: FALLBACK_CLIENT_TYPE_OPTIONS,
    clientBudgetOptions: FALLBACK_BUDGET_OPTIONS,
    shortNoteOptions: FALLBACK_SHORT_NOTE_OPTIONS,
    lostReasonOptions: FALLBACK_LOST_REASON_OPTIONS,
    citySuggestions: [],
    defaults: { status: "new", quality: "warm", budget: "budget_not_specified", clientType: "not_specified" },
    followUpTypes: FALLBACK_FOLLOW_UP_OPTIONS.map((item) => item.value),
  });
  const [customerForm, setCustomerForm] = useState({
    name: "",
    mobile: "",
    email: "",
    pincode: "",
    city: "",
    address: "",
  });
  const [form, setForm] = useState({
    leadStatus: "new",
    leadQuality: "warm",
    clientType: "not_specified",
    assignedUserId: "",
    clientBudgets: ["budget_not_specified"],
    shortNotes: [],
    requirement: "",
    notes: "",
    orderNumber: "",
    orderValue: "",
    productSold: "",
    lostReasons: [],
    timelineNote: "",
  });
  const [followUpForm, setFollowUpForm] = useState({
    followUpType: "call",
    nextFollowUpAt: "",
    note: "",
  });

  const statusOptions = useMemo(
    () => toOptionList(options?.statuses, FALLBACK_STATUS_OPTIONS),
    [options?.statuses],
  );
  const qualityOptions = useMemo(
    () => toOptionList(options?.qualities, FALLBACK_QUALITY_OPTIONS),
    [options?.qualities],
  );
  const clientTypeOptions = useMemo(
    () => toOptionList(options?.clientTypeOptions, FALLBACK_CLIENT_TYPE_OPTIONS),
    [options?.clientTypeOptions],
  );
  const clientBudgetOptions = useMemo(
    () => toOptionList(options?.clientBudgetOptions, FALLBACK_BUDGET_OPTIONS),
    [options?.clientBudgetOptions],
  );
  const shortNoteOptions = useMemo(
    () => toOptionList(options?.shortNoteOptions, FALLBACK_SHORT_NOTE_OPTIONS),
    [options?.shortNoteOptions],
  );
  const lostReasonOptions = useMemo(
    () => toOptionList(options?.lostReasonOptions, FALLBACK_LOST_REASON_OPTIONS),
    [options?.lostReasonOptions],
  );
  const citySuggestions = useMemo(
    () =>
      Array.isArray(options?.citySuggestions)
        ? options.citySuggestions.map((item) => normalizeText(item)).filter(Boolean)
        : [],
    [options?.citySuggestions],
  );

  const followUpOptions = useMemo(() => {
    const raw = Array.isArray(options?.followUpTypes) ? options.followUpTypes : [];
    if (raw.length === 0) {
      return FALLBACK_FOLLOW_UP_OPTIONS;
    }
    return raw
      .map((value) => {
        const key = normalizeText(value).toLowerCase();
        return {
          value: key,
          label: key ? key.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase()) : "",
        };
      })
      .filter((item) => item.value);
  }, [options?.followUpTypes]);

  const followUpHistory = useMemo(
    () =>
      (Array.isArray(lead?.followUps) ? lead.followUps : []).sort(
        (left, right) =>
          new Date(right?.createdAt || right?.nextFollowUpAt || 0).getTime() -
          new Date(left?.createdAt || left?.nextFollowUpAt || 0).getTime(),
      ),
    [lead?.followUps],
  );

  const followUpState = useMemo(() => {
    const nowMs = Date.now();
    const pending = (Array.isArray(lead?.followUps) ? lead.followUps : [])
      .filter((item) => normalizeText(item?.status) === "pending")
      .map((item) => ({
        ...item,
        atMs: new Date(item?.nextFollowUpAt || 0).getTime(),
      }))
      .filter((item) => Number.isFinite(item.atMs) && item.atMs > 0)
      .sort((a, b) => a.atMs - b.atMs);

    const overdue = pending.filter((item) => item.atMs <= nowMs);
    const upcoming = pending.filter((item) => item.atMs > nowMs);
    const oldestOverdue = overdue.length > 0 ? overdue[0] : null;
    const nextUpcoming = upcoming.length > 0 ? upcoming[0] : null;
    const overdueDays = oldestOverdue
      ? Math.max(1, Math.ceil((nowMs - oldestOverdue.atMs) / (24 * 60 * 60 * 1000)))
      : 0;

    return {
      hasOverdue: overdue.length > 0,
      overdueDays,
      oldestOverdue,
      nextUpcoming,
      hasFuturePending: upcoming.length > 0,
      pendingCount: pending.length,
    };
  }, [lead?.followUps]);
  const isActiveLead = isActiveLeadStatus(form?.leadStatus || lead?.leadStatus);

  // clientType is what makes a conversion worth Rs 5,000 instead of Rs 1,000,
  // so the two conversion-bearing actions ask for it before they run rather
  // than reporting a corporate lead as an ordinary one.
  const [clientTypeDialog, setClientTypeDialog] = useState({ open: false, intent: "", busy: false, error: "" });
  const [markingPotential, setMarkingPotential] = useState(false);
  const potentialLeadState = lead?.potentialLead || null;
  // Website orders qualify server-side with no agent present, so they are
  // exempt from the gate and report at the standard value.
  const clientTypeGateApplies = normalizeKey(lead?.source) !== "order";
  const canRemoveFollowUp = ["lost", "sales_qualified"].includes(normalizeKey(lead?.leadStatus));

  useEffect(() => {
    if (!error) {
      return;
    }
    setToast({
      type: "error",
      title: "Action Required",
      description: error,
    });
  }, [error]);

  useEffect(() => {
    if (!message) {
      return;
    }
    setToast({
      type: "success",
      title: "Update Saved",
      description: message,
    });
  }, [message]);

  useEffect(() => {
    if (!toast) {
      return undefined;
    }
    const timer = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadLead = useCallback(async () => {
    if (!leadId) {
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to load lead.");
        return;
      }

      const leadPayload = payload?.lead || null;
      const nextOptions = payload?.options || {};
      const defaults = nextOptions?.defaults || {};
      const nextStatusOptions = toOptionList(nextOptions?.statuses, FALLBACK_STATUS_OPTIONS);
      const nextQualityOptions = toOptionList(nextOptions?.qualities, FALLBACK_QUALITY_OPTIONS);
      const nextClientTypeOptions = toOptionList(nextOptions?.clientTypeOptions, FALLBACK_CLIENT_TYPE_OPTIONS);
      const nextBudgetOptions = toOptionList(nextOptions?.clientBudgetOptions, FALLBACK_BUDGET_OPTIONS);
      const nextShortNoteOptions = toOptionList(nextOptions?.shortNoteOptions, FALLBACK_SHORT_NOTE_OPTIONS);
      const nextLostReasonOptions = toOptionList(
        nextOptions?.lostReasonOptions,
        FALLBACK_LOST_REASON_OPTIONS,
      );
      const defaultStatus = normalizeKey(defaults?.status) || normalizeKey(nextStatusOptions[0]?.key) || "new";
      const defaultQuality = normalizeKey(defaults?.quality) || normalizeKey(nextQualityOptions[0]?.key) || "warm";
      const defaultClientType =
        normalizeKey(defaults?.clientType) ||
        normalizeKey(nextClientTypeOptions[0]?.key) ||
        "not_specified";
      const defaultBudget =
        normalizeKey(defaults?.budget) ||
        normalizeKey(nextBudgetOptions[0]?.key) ||
        "budget_not_specified";

      setLead(leadPayload);
      setBehavior(payload?.visitorBehavior || null);
      setPermissions({
        canReassign: payload?.permissions?.canReassign !== false,
      });
      setOptions({
        assignableUsers: Array.isArray(nextOptions?.assignableUsers) ? nextOptions.assignableUsers : [],
        statuses: nextStatusOptions,
        qualities: nextQualityOptions,
        clientTypeOptions: nextClientTypeOptions,
        clientBudgetOptions: nextBudgetOptions,
        shortNoteOptions: nextShortNoteOptions,
        lostReasonOptions: nextLostReasonOptions,
        citySuggestions: Array.isArray(nextOptions?.citySuggestions) ? nextOptions.citySuggestions : [],
        defaults: {
          status: defaultStatus,
          quality: defaultQuality,
          budget: defaultBudget,
          clientType: defaultClientType,
        },
        followUpTypes: Array.isArray(nextOptions?.followUpTypes)
          ? nextOptions.followUpTypes
          : FALLBACK_FOLLOW_UP_OPTIONS.map((item) => item.value),
      });

      const leadBudgets = Array.isArray(leadPayload?.clientBudgets)
        ? leadPayload.clientBudgets.map((item) => normalizeKey(item)).filter(Boolean)
        : [];
      const selectedBudgets = leadBudgets.length > 0 ? leadBudgets : [defaultBudget];
      const leadShortNotes = Array.isArray(leadPayload?.shortNotes)
        ? leadPayload.shortNotes.map((item) => normalizeKey(item)).filter(Boolean)
        : [];
      const leadLostReasons = Array.isArray(leadPayload?.lostReasons)
        ? leadPayload.lostReasons.map((item) => normalizeKey(item)).filter(Boolean)
        : [];

      setCustomerForm({
        name: leadPayload?.name || "",
        mobile: leadPayload?.mobile || "",
        email: leadPayload?.email || "",
        pincode: leadPayload?.location?.pincode || "",
        city: leadPayload?.location?.city || "",
        address: leadPayload?.location?.address || "",
      });

      setForm({
        leadStatus: normalizeKey(leadPayload?.leadStatus) || defaultStatus,
        leadQuality: normalizeKey(leadPayload?.leadQuality) || defaultQuality,
        clientType: normalizeKey(leadPayload?.clientType) || defaultClientType,
        assignedUserId: leadPayload?.assignedUser?.id || "",
        clientBudgets: selectedBudgets,
        shortNotes: leadShortNotes,
        requirement: leadPayload?.requirement || "",
        notes: leadPayload?.notes || "",
        orderNumber: leadPayload?.conversion?.orderNumber || "",
        orderValue:
          leadPayload?.conversion?.orderValue || leadPayload?.conversion?.orderValue === 0
            ? String(leadPayload.conversion.orderValue)
            : "",
        productSold: leadPayload?.productSold || "",
        lostReasons: leadLostReasons,
        timelineNote: "",
      });
      setFollowUpForm((previous) => ({
        ...previous,
        followUpType: previous.followUpType || "call",
        nextFollowUpAt: isActiveLeadStatus(leadPayload?.leadStatus)
          ? getSuggestedFollowUpDateTime(leadPayload?.leadStatus)
          : "",
        note: "",
      }));
    } catch {
      setError("Failed to load lead.");
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    loadLead();
  }, [loadLead]);

  useEffect(() => {
    const defaultStatus = normalizeKey(options?.defaults?.status) || statusOptions[0]?.key || "new";
    const defaultQuality = normalizeKey(options?.defaults?.quality) || qualityOptions[0]?.key || "warm";
    const defaultClientType =
      normalizeKey(options?.defaults?.clientType) || clientTypeOptions[0]?.key || "not_specified";
    const defaultBudget =
      normalizeKey(options?.defaults?.budget) || clientBudgetOptions[0]?.key || "budget_not_specified";
    const defaultFollowUpType = followUpOptions[0]?.value || "call";
    const clientTypeKeySet = new Set(clientTypeOptions.map((item) => item.key));
    const budgetKeySet = new Set(clientBudgetOptions.map((item) => item.key));
    const shortNoteKeySet = new Set(shortNoteOptions.map((item) => item.key));
    const lostReasonKeySet = new Set(lostReasonOptions.map((item) => item.key));

    setForm((previous) => {
      const nextBudgets = (Array.isArray(previous.clientBudgets) ? previous.clientBudgets : [])
        .map((item) => normalizeKey(item))
        .filter((item) => budgetKeySet.has(item));

      const nextShortNotes = (Array.isArray(previous.shortNotes) ? previous.shortNotes : [])
        .map((item) => normalizeKey(item))
        .filter((item) => shortNoteKeySet.has(item));
      const nextLostReasons = (Array.isArray(previous.lostReasons) ? previous.lostReasons : [])
        .map((item) => normalizeKey(item))
        .filter((item) => lostReasonKeySet.has(item));

      return {
        ...previous,
        leadStatus: statusOptions.some((item) => item.key === previous.leadStatus)
          ? previous.leadStatus
          : defaultStatus,
        leadQuality: qualityOptions.some((item) => item.key === previous.leadQuality)
          ? previous.leadQuality
          : defaultQuality,
        clientType: clientTypeKeySet.has(previous.clientType) ? previous.clientType : defaultClientType,
        clientBudgets: nextBudgets.length > 0 ? nextBudgets : [defaultBudget],
        shortNotes: nextShortNotes,
        lostReasons: nextLostReasons,
      };
    });

    setFollowUpForm((previous) => ({
      ...previous,
      followUpType: followUpOptions.some((item) => item.value === previous.followUpType)
        ? previous.followUpType
        : defaultFollowUpType,
    }));
  }, [
    clientBudgetOptions,
    clientTypeOptions,
    followUpOptions,
    options?.defaults,
    qualityOptions,
    shortNoteOptions,
    statusOptions,
    lostReasonOptions,
  ]);

  async function saveLead(event, mode = "normal", clientTypeOverride = "") {
    event?.preventDefault?.();
    if (!leadId) {
      return;
    }

    const nextStatusKey = normalizeKey(form.leadStatus);
    const isTerminalStatusSelection = nextStatusKey === "lost" || nextStatusKey === "sales_qualified";
    const requestedMode =
      mode === "with_follow_up" && !isTerminalStatusSelection ? "with_follow_up" : "normal";
    const nextFollowUpAt = normalizeText(followUpForm.nextFollowUpAt);
    const followUpNote = normalizeText(followUpForm.note);

    // Sales Qualified fires the offline conversion. Ask for the client type
    // rather than saving a lead whose corporate value can never be recovered.
    const effectiveClientType = normalizeKey(clientTypeOverride) || normalizeKey(form.clientType);
    if (
      nextStatusKey === "sales_qualified" &&
      clientTypeGateApplies &&
      (!effectiveClientType || effectiveClientType === "not_specified")
    ) {
      setError("");
      setMessage("");
      setClientTypeDialog({ open: true, intent: "sales_qualified", mode: requestedMode, busy: false, error: "" });
      return;
    }
    if (normalizeKey(form.leadStatus) === "lost" && (!Array.isArray(form.lostReasons) || form.lostReasons.length === 0)) {
      setError("Reason for Lost is mandatory when status is Lost.");
      setMessage("");
      return;
    }
    if (requestedMode === "with_follow_up") {
      if (!nextFollowUpAt) {
        setError("Please select next follow-up date/time before saving.");
        setMessage("");
        return;
      }
      if (!followUpNote) {
        setError("Please add follow-up note before using Save + Schedule Follow-up.");
        setMessage("");
        return;
      }
    }

    setSaving(true);
    setSaveMode(requestedMode);
    setError("");
    setMessage("");

    try {
      const followUpInput = {
        followUpType: followUpForm.followUpType || "call",
        nextFollowUpAt,
        note: followUpNote,
      };
      const shouldSendFollowUp = requestedMode === "with_follow_up";
      const requestBody = {
        leadStatus: form.leadStatus,
        leadQuality: form.leadQuality,
        clientType: effectiveClientType,
        assignedUserId: form.assignedUserId,
        clientBudgets: form.clientBudgets,
        shortNotes: form.shortNotes,
        lostReasons: form.lostReasons,
        requirement: form.requirement,
        notes: form.notes,
        orderNumber: form.orderNumber,
        orderValue: Number(form.orderValue) || 0,
        productSold: form.productSold,
        timelineNote: form.timelineNote,
      };
      if (shouldSendFollowUp) {
        requestBody.followUp = followUpInput;
      }

      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to update lead.");
        return;
      }

      const followUpDate = normalizeText(followUpInput.nextFollowUpAt);
      if (shouldSendFollowUp && followUpDate) {
        const parsed = new Date(followUpDate);
        const scheduledFor = Number.isNaN(parsed.getTime()) ? followUpDate : parsed.toLocaleString("en-IN");
        setMessage(`Lead saved. Next follow-up scheduled for ${scheduledFor}.`);
      } else {
        setMessage("Lead updated successfully.");
      }
      setForm((previous) => ({ ...previous, timelineNote: "", clientType: effectiveClientType }));
      setFollowUpForm((previous) => ({
        ...previous,
        nextFollowUpAt:
          normalizeKey(form.leadStatus) === "sales_qualified" || normalizeKey(form.leadStatus) === "lost"
            ? ""
            : getSuggestedFollowUpDateTime(form.leadStatus),
        note: "",
      }));
      if (nextStatusKey === "sales_qualified") {
        setCelebrationName(normalizeText(lead?.assignedUser?.name) || "Agent");
        setTimeout(() => setCelebrationName(""), 3500);
      }
      await loadLead();
    } catch {
      setError("Failed to update lead.");
    } finally {
      setSaving(false);
      setSaveMode("normal");
    }
  }

  /**
   * PotentialLead_Offline - a different conversion from SalesQualified, not a
   * replacement for it. A lead marked here can still qualify later and both
   * conversions reach Google. The server refuses a second upload, so pressing
   * this twice is harmless.
   */
  async function markPotentialLead(clientTypeOverride = "") {
    if (!leadId) {
      return;
    }
    const effectiveClientType = normalizeKey(clientTypeOverride) || normalizeKey(form.clientType);
    if (
      clientTypeGateApplies &&
      (!effectiveClientType || effectiveClientType === "not_specified")
    ) {
      setError("");
      setMessage("");
      setClientTypeDialog({ open: true, intent: "potential_lead", mode: "normal", busy: false, error: "" });
      return false;
    }

    setMarkingPotential(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}/potential-lead`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(effectiveClientType ? { clientType: effectiveClientType } : {}),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to mark lead as potential.");
        return false;
      }
      setMessage(normalizeText(payload?.message) || "Marked as potential lead.");
      setForm((previous) => ({ ...previous, clientType: effectiveClientType }));
      await loadLead();
      return true;
    } catch {
      setError("Failed to mark lead as potential.");
      return false;
    } finally {
      setMarkingPotential(false);
    }
  }

  /** Single confirm handler for both gated actions. */
  async function confirmClientType(selectedKey) {
    const chosen = normalizeKey(selectedKey);
    if (!chosen) {
      return;
    }
    const intent = clientTypeDialog.intent;
    const mode = clientTypeDialog.mode || "normal";
    setClientTypeDialog((previous) => ({ ...previous, busy: true, error: "" }));
    setForm((previous) => ({ ...previous, clientType: chosen }));
    if (intent === "potential_lead") {
      await markPotentialLead(chosen);
    } else {
      await saveLead(null, mode, chosen);
    }
    setClientTypeDialog({ open: false, intent: "", mode: "normal", busy: false, error: "" });
  }
  async function addShortNoteOption() {
    const label = normalizeText(newShortNoteLabel);
    if (!label) {
      return;
    }

    setAddingShortNote(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/crm/config/short-notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ label }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to add short note.");
        return;
      }

      const addedKey = normalizeKey(payload?.option?.key);
      const nextConfig = payload?.config || {};
      setOptions((previous) => ({
        ...previous,
        shortNoteOptions: toOptionList(nextConfig?.shortNoteOptions, previous.shortNoteOptions),
      }));
      if (addedKey) {
        setForm((previous) => ({
          ...previous,
          shortNotes: toggleKeyInList(previous.shortNotes, addedKey, true),
        }));
      }
      setNewShortNoteLabel("");
      setMessage(normalizeText(payload?.message) || "Short note added.");
    } catch {
      setError("Failed to add short note.");
    } finally {
      setAddingShortNote(false);
    }
  }

  async function addLostReasonOption() {
    const label = normalizeText(newLostReasonLabel);
    if (!label) {
      return;
    }

    setAddingLostReason(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/crm/config/lost-reasons", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ label }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to add lost reason.");
        return;
      }

      const addedKey = normalizeKey(payload?.option?.key);
      const nextConfig = payload?.config || {};
      setOptions((previous) => ({
        ...previous,
        lostReasonOptions: toOptionList(nextConfig?.lostReasonOptions, previous.lostReasonOptions),
      }));
      if (addedKey) {
        setForm((previous) => ({
          ...previous,
          lostReasons: toggleKeyInList(previous.lostReasons, addedKey, true),
        }));
      }
      setNewLostReasonLabel("");
      setMessage(normalizeText(payload?.message) || "Lost reason added.");
    } catch {
      setError("Failed to add lost reason.");
    } finally {
      setAddingLostReason(false);
    }
  }

  async function autofillCityByPincode(pincodeInput) {
    const pincode = normalizeText(pincodeInput).replace(/\D+/g, "");
    if (!pincode || pincode.length !== 6) {
      return;
    }
    setLoadingPincodeCity(true);
    try {
      const response = await fetch(`/api/location/pincode?pincode=${encodeURIComponent(pincode)}`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        return;
      }
      const city = normalizeText(payload?.city);
      if (city) {
        setCustomerForm((previous) => ({ ...previous, city }));
      }
    } finally {
      setLoadingPincodeCity(false);
    }
  }

  async function saveCustomerProfile(event) {
    event.preventDefault();
    if (!leadId) {
      return;
    }

    const name = normalizeText(customerForm.name);
    const mobile = normalizeText(customerForm.mobile);
    if (!name) {
      setError("Customer name is required.");
      setMessage("");
      return;
    }
    if (!mobile) {
      setError("Customer mobile is required.");
      setMessage("");
      return;
    }

    setSavingCustomer(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerProfile: {
            name,
            mobile,
            email: customerForm.email,
            pincode: customerForm.pincode,
            city: customerForm.city,
            address: customerForm.address,
          },
        }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to update customer profile.");
        return;
      }

      setMessage("Customer information updated successfully.");
      await loadLead();
    } catch {
      setError("Failed to update customer profile.");
    } finally {
      setSavingCustomer(false);
    }
  }

  async function cancelFollowUp(followUpId) {
    const id = normalizeText(followUpId);
    if (!leadId || !id) {
      return;
    }

    setCancellingFollowUpId(id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/admin/crm/leads/${leadId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ cancelFollowUpId: id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        setError(normalizeText(payload?.message) || "Failed to remove follow-up.");
        return;
      }
      setMessage("Pending follow-up removed successfully.");
      await loadLead();
    } catch {
      setError("Failed to remove follow-up.");
    } finally {
      setCancellingFollowUpId("");
    }
  }

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
        Loading lead details...
      </section>
    );
  }

  if (!lead) {
    return (
      <section className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        {error || "Lead not found."}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Lead Details</h1>
        <p className="mt-1 text-sm text-slate-600">Manage lead profile, follow-ups and conversion updates.</p>
      </div>

      {toast ? (
        <div className="fixed bottom-6 right-6 z-50 w-full max-w-sm px-3 sm:px-0">
          <div
            className={`rounded-xl border p-4 shadow-xl ${
              toast.type === "error"
                ? "border-rose-200 bg-white text-rose-900"
                : "border-emerald-200 bg-white text-emerald-900"
            }`}
            role="alert"
            aria-live="polite"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold">
                  {toast.type === "error" ? "Attention Required" : toast.title || "Success"}
                </p>
                <p className="mt-1 text-sm leading-5 text-slate-700">{toast.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {celebrationName ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-start justify-center pt-20">
          <style jsx>{`
            @keyframes crmBalloonFloat {
              0% { transform: translateY(40px) scale(0.9); opacity: 0; }
              15% { opacity: 1; }
              100% { transform: translateY(-280px) scale(1.08); opacity: 0; }
            }
          `}</style>
          <div className="rounded-xl border border-amber-300 bg-white/95 px-5 py-3 text-center shadow-lg">
            <p className="text-base font-bold text-amber-700">Congratulations {celebrationName}!</p>
            <p className="text-sm text-slate-700">Lead moved to Sales Qualified.</p>
          </div>
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <span
              key={`celebration-${item}`}
              className="absolute text-3xl"
              style={{
                left: `${14 + item * 14}%`,
                bottom: 16,
                animation: `crmBalloonFloat ${2.2 + item * 0.15}s ease-out forwards`,
              }}
            >
              {item % 2 === 0 ? "🎈" : "🎉"}
            </span>
          ))}
        </div>
      ) : null}

      {isActiveLead ? (
        followUpState.hasOverdue ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-rose-800">
                  Follow-up overdue ({followUpState.overdueDays} day{followUpState.overdueDays > 1 ? "s" : ""})
                </p>
                <p className="text-xs text-rose-700">
                  Please schedule next follow-up before status or assignment change.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  followUpActionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Schedule Now
              </button>
            </div>
          </div>
        ) : followUpState.nextUpcoming ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 shadow-sm">
            <span className="font-semibold">Next follow-up:</span>{" "}
            {formatDate(followUpState.nextUpcoming.nextFollowUpAt)}
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
            No future follow-up scheduled. Status change needs valid next follow-up.
          </div>
        )
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <form onSubmit={saveCustomerProfile} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Customer Information</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Customer Name</span>
                <input
                  type="text"
                  value={customerForm.name}
                  onChange={(event) => setCustomerForm((previous) => ({ ...previous, name: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Mobile Number</span>
                <input
                  type="text"
                  value={customerForm.mobile}
                  onChange={(event) => setCustomerForm((previous) => ({ ...previous, mobile: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Email</span>
                <input
                  type="email"
                  value={customerForm.email}
                  onChange={(event) => setCustomerForm((previous) => ({ ...previous, email: event.target.value }))}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Pincode (Optional)</span>
                <input
                  type="text"
                  value={customerForm.pincode}
                  onChange={(event) =>
                    setCustomerForm((previous) => ({
                      ...previous,
                      pincode: normalizeText(event.target.value).replace(/\D+/g, "").slice(0, 6),
                    }))
                  }
                  onBlur={(event) => autofillCityByPincode(event.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>City</span>
                <input
                  type="text"
                  value={customerForm.city}
                  onChange={(event) => setCustomerForm((previous) => ({ ...previous, city: event.target.value }))}
                  list="crm-city-suggestion-list"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
                <datalist id="crm-city-suggestion-list">
                  {citySuggestions.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
                <span>Address</span>
                <textarea
                  rows={2}
                  value={customerForm.address}
                  onChange={(event) => setCustomerForm((previous) => ({ ...previous, address: event.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>RFID</span>
                <input type="text" value={lead.rfid || ""} readOnly className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-800" />
              </label>
              <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Campaign</span>
                <input type="text" value={lead.attribution?.utmCampaign || ""} readOnly className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-800" />
              </label>
            </div>
            <button
              type="submit"
              disabled={savingCustomer}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {savingCustomer ? "Updating..." : loadingPincodeCity ? "Fetching City..." : "Update Customer Info"}
            </button>
          </form>

          {/*
            PotentialLead_Offline. Separate from Sales Qualified on purpose: a
            lead marked here can still qualify later and both conversions are
            reported. One press only - the server refuses a second upload.
          */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Potential Lead</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Mark this when the lead looks promising. This is the stage before Sales
                  Qualified, and it does not replace it.
                </p>
              </div>
              {potentialLeadState?.marked ? (
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    potentialLeadState.sent
                      ? "bg-emerald-50 text-emerald-700"
                      : potentialLeadState.skipReason
                        ? "bg-rose-50 text-rose-700"
                        : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {potentialLeadState.sent
                    ? "Marked - uploaded"
                    : potentialLeadState.skipReason
                      ? "Marked - not sent"
                      : "Marked - queued"}
                </span>
              ) : null}
            </div>

            {potentialLeadState?.marked ? (
              <div className="space-y-1 text-xs text-slate-600">
                <p>
                  Marked on{" "}
                  <span className="font-semibold text-slate-800">
                    {potentialLeadState.markedAt
                      ? new Date(potentialLeadState.markedAt).toLocaleString("en-IN")
                      : "-"}
                  </span>
                </p>
                {/*
                  A skipped upload must never read as "queued". no_click_id
                  will not become true on a retry, so telling an agent it is
                  still on its way is false reassurance - the exact failure
                  mode this pipeline exists to remove.
                */}
                {!potentialLeadState.sent && potentialLeadState.skipReason ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-700">
                    Not sent to Google Ads: <span className="font-semibold">{potentialLeadState.skipReason}</span>
                    {potentialLeadState.skipReason === "no_click_id"
                      ? " - this lead has no Google click identifier, so there is nothing to attribute the conversion to. It will not retry."
                      : " - it will retry automatically."}
                  </p>
                ) : null}
                {!potentialLeadState.sent && !potentialLeadState.skipReason ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-amber-800">
                    Queued for upload to Google Ads. The conversion uploads out of band and
                    retries on failure.
                  </p>
                ) : null}
                {potentialLeadState.doubleCounted ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-amber-800">
                    This lead also reported Sales Qualified, so both conversions are counted.
                    Scheduled for retraction in phase 2.
                  </p>
                ) : null}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => markPotentialLead()}
                  disabled={markingPotential}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                >
                  {markingPotential ? "Marking..." : "Mark as Potential Lead"}
                </button>
                {potentialLeadState?.skipReason ? (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
                    Last Google Ads upload did not complete: {potentialLeadState.skipReason}
                  </p>
                ) : null}
              </>
            )}
          </section>

          <form
            onSubmit={saveLead}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-slate-900">Lead Information</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Lead Status</span>
              <select
                value={form.leadStatus}
                onChange={(event) => {
                  const nextStatus = event.target.value;
                  setForm((previous) => ({ ...previous, leadStatus: nextStatus }));
                  if (isActiveLeadStatus(nextStatus)) {
                    setFollowUpForm((previous) => ({
                      ...previous,
                      nextFollowUpAt: getSuggestedFollowUpDateTime(nextStatus),
                    }));
                  }
                }}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              >
                {statusOptions.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Lead Quality</span>
              <select
                value={form.leadQuality}
                onChange={(event) => setForm((previous) => ({ ...previous, leadQuality: event.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              >
                {qualityOptions.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Client Type</span>
              <select
                value={form.clientType}
                onChange={(event) => setForm((previous) => ({ ...previous, clientType: event.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              >
                {clientTypeOptions.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-2">
              <span>Assigned User</span>
              <select
                value={form.assignedUserId}
                onChange={(event) => setForm((previous) => ({ ...previous, assignedUserId: event.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                disabled={!permissions.canReassign}
              >
                <option value="">Unassigned</option>
                {(Array.isArray(options.assignableUsers) ? options.assignableUsers : []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {!permissions.canReassign ? (
              <p className="-mt-1 text-xs text-slate-500 sm:col-span-2">
                You can reassign only your assigned leads.
              </p>
            ) : null}
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Product Sold</span>
              <input
                type="text"
                value={form.productSold}
                onChange={(event) => setForm((previous) => ({ ...previous, productSold: event.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Order Number</span>
              <input
                type="text"
                value={form.orderNumber}
                onChange={(event) => setForm((previous) => ({ ...previous, orderNumber: event.target.value }))}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Order Value</span>
              <input
                type="number"
                value={form.orderValue}
                onChange={(event) => setForm((previous) => ({ ...previous, orderValue: event.target.value }))}
                min="0"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
            </label>
          </div>

          <article className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Client Budget (Multi Select)</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {clientBudgetOptions.map((item) => {
                const checked = form.clientBudgets.includes(item.key);
                return (
                  <label
                    key={item.key}
                    className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          clientBudgets: toggleKeyInList(previous.clientBudgets, item.key, event.target.checked),
                        }))
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </article>

          <article className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Short Notes (Multi Select)</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {shortNoteOptions.map((item) => {
                const checked = form.shortNotes.includes(item.key);
                return (
                  <label
                    key={item.key}
                    className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          shortNotes: toggleKeyInList(previous.shortNotes, item.key, event.target.checked),
                        }))
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newShortNoteLabel}
                onChange={(event) => setNewShortNoteLabel(event.target.value)}
                placeholder="Add new short note option"
                className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
              />
              <button
                type="button"
                onClick={addShortNoteOption}
                disabled={addingShortNote || !normalizeText(newShortNoteLabel)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
              >
                {addingShortNote ? "Adding..." : "Add for All Sales"}
              </button>
            </div>
          </article>

          {normalizeKey(form.leadStatus) === "lost" ? (
            <article className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Reason For Lost (Multi Select)
              </h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {lostReasonOptions.map((item) => {
                  const checked = form.lostReasons.includes(item.key);
                  return (
                    <label
                      key={item.key}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setForm((previous) => ({
                            ...previous,
                            lostReasons: toggleKeyInList(previous.lostReasons, item.key, event.target.checked),
                          }))
                        }
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newLostReasonLabel}
                  onChange={(event) => setNewLostReasonLabel(event.target.value)}
                  placeholder="Add new lost reason option"
                  className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                />
                <button
                  type="button"
                  onClick={addLostReasonOption}
                  disabled={addingLostReason || !normalizeText(newLostReasonLabel)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {addingLostReason ? "Adding..." : "Add Lost Reason"}
                </button>
              </div>
              <p className="mt-2 text-xs font-semibold text-rose-700">
                Reason for Lost is mandatory when status is Lost.
              </p>
            </article>
          ) : null}

          <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Requirement</span>
            <textarea
              rows={3}
              value={form.requirement}
              onChange={(event) => setForm((previous) => ({ ...previous, requirement: event.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Notes</span>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(event) => setForm((previous) => ({ ...previous, notes: event.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>Timeline Note</span>
            <textarea
              rows={2}
              value={form.timelineNote}
              onChange={(event) => setForm((previous) => ({ ...previous, timelineNote: event.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
            >
              {saving && saveMode === "normal" ? "Saving..." : "Save Changes"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(event) => saveLead(event, "with_follow_up")}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60"
            >
              {saving && saveMode === "with_follow_up" ? "Saving..." : "Save + Schedule Follow-up"}
            </button>
          </div>
        </form>
        </div>

        <section className="space-y-4">
          <article
            ref={followUpActionRef}
            className="rounded-xl border-2 border-indigo-200 bg-indigo-50 p-4 shadow-sm lg:sticky lg:top-20"
          >
            <h2 className="text-sm font-semibold text-indigo-900">Next Follow-up (Important)</h2>
            <p className="mt-1 text-xs text-indigo-800">
              Active leads should always have one future follow-up. Use <span className="font-semibold">Save + Schedule Follow-up</span> to enforce.
            </p>
            <div className="mt-3 space-y-2">
              <select
                value={followUpForm.followUpType}
                onChange={(event) =>
                  setFollowUpForm((previous) => ({ ...previous, followUpType: event.target.value }))
                }
                className="h-10 w-full rounded-lg border border-indigo-300 bg-white px-3 text-sm"
              >
                {followUpOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                type="datetime-local"
                value={followUpForm.nextFollowUpAt}
                onChange={(event) =>
                  setFollowUpForm((previous) => ({ ...previous, nextFollowUpAt: event.target.value }))
                }
                className="h-10 w-full rounded-lg border border-indigo-300 bg-white px-3 text-sm"
              />
              <textarea
                rows={3}
                value={followUpForm.note}
                onChange={(event) => setFollowUpForm((previous) => ({ ...previous, note: event.target.value }))}
                placeholder="Follow-up note"
                className="w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </article>

          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-900">Visitor Behaviour</h2>
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              <p>Pages Visited: {behavior?.pagesVisited?.length || 0}</p>
              <p>Products Viewed: {behavior?.productsViewed?.length || 0}</p>
              <p>Total Page Views: {behavior?.totalPageViews || 0}</p>
              <p>Time on Website: {Math.round((Number(behavior?.totalTimeMs) || 0) / 1000)} sec</p>
            </div>
          </article>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Follow Up History</h2>
          {followUpHistory.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No follow-up history yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {followUpHistory.map((item) => (
                <article
                  key={item.id}
                  className={`rounded-lg border p-3 text-sm ${
                    item.status === "pending" &&
                    new Date(item.nextFollowUpAt || 0).getTime() <= Date.now()
                      ? "border-rose-200 bg-rose-50"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{item.followUpType || "call"}</p>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        item.status === "pending" &&
                        new Date(item.nextFollowUpAt || 0).getTime() <= Date.now()
                          ? "bg-rose-100 text-rose-700"
                          : item.status === "pending"
                            ? "bg-indigo-100 text-indigo-700"
                          : item.status === "cancelled"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {item.status === "pending" &&
                      new Date(item.nextFollowUpAt || 0).getTime() <= Date.now()
                        ? "Overdue"
                        : item.status === "pending"
                        ? "Next"
                        : item.status === "cancelled"
                          ? "Replaced"
                          : "Completed"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">Scheduled: {formatDate(item.nextFollowUpAt)}</p>
                  <p className="text-xs text-slate-500">Created: {formatDate(item.createdAt)}</p>
                  <p className="mt-1 text-xs text-slate-700">{item.note || "-"}</p>
                  {item.status === "pending" && canRemoveFollowUp ? (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => cancelFollowUp(item.id)}
                        disabled={cancellingFollowUpId === item.id}
                        className="rounded-md border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                      >
                        {cancellingFollowUpId === item.id ? "Removing..." : "Remove Follow-up"}
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Timeline</h2>
          {Array.isArray(lead.timeline) && lead.timeline.length > 0 ? (
            <div className="mt-3 max-h-[440px] space-y-2 overflow-y-auto pr-1">
              {lead.timeline.map((item, index) => (
                <article
                  key={`${item.createdAt}-${index}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
                >
                  <p className="font-semibold text-slate-900">{item.title || item.actionType || "Activity"}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{formatDate(item.createdAt)}</p>
                  <p className="mt-1 text-xs text-slate-700">{item.description || "-"}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No timeline entries yet.</p>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Pages Visited</h2>
          {Array.isArray(behavior?.pagesVisited) && behavior.pagesVisited.length > 0 ? (
            <div className="mt-3 space-y-2 text-sm">
              {behavior.pagesVisited.map((item) => (
                <div
                  key={`${item.path}-${item.lastViewedAt}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <p className="font-medium text-slate-800">{item.path || "-"}</p>
                  <p className="text-xs text-slate-600">Views: {item.count}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No page activity captured.</p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Products Viewed</h2>
          {Array.isArray(behavior?.productsViewed) && behavior.productsViewed.length > 0 ? (
            <div className="mt-3 space-y-2 text-sm">
              {behavior.productsViewed.map((item) => (
                <div
                  key={`${item.path}-${item.lastViewedAt}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <p className="font-medium text-slate-800">{item.path || "-"}</p>
                  <p className="text-xs text-slate-600">Views: {item.count}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No product view activity captured.</p>
          )}
        </section>
      </div>

      <ClientTypeRequiredDialog
        open={clientTypeDialog.open}
        options={clientTypeOptions}
        busy={clientTypeDialog.busy}
        error={clientTypeDialog.error}
        actionLabel={
          clientTypeDialog.intent === "potential_lead"
            ? "Save & Mark Potential"
            : "Save & Mark Qualified"
        }
        onCancel={() =>
          setClientTypeDialog({ open: false, intent: "", mode: "normal", busy: false, error: "" })
        }
        onConfirm={confirmClientType}
      />
    </section>
  );
}
