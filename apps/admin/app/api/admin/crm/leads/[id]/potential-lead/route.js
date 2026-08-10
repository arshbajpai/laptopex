import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/mongodb";
import CrmLead from "@/models/CrmLead";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { canAccessCrm, canManageCrmAssignments } from "@/config/user-access";
import {
  CLIENT_TYPE_REQUIRED_MESSAGE,
  getCrmConfig,
  isAllowedClientType,
  isUsableClientType,
  requiresClientTypeForConversion,
} from "@/utils/crmConfig";
import { reportPotentialLead } from "@/utils/googleAdsConversion";
import { formatCrmLeadPayload, normalizeCrmKey, normalizeText, toTimelineItem } from "@/utils/adminCrm";

function isValidLeadId(value) {
  const id = normalizeText(value);
  return id && mongoose.Types.ObjectId.isValid(id) ? id : "";
}

function shouldRestrictToOwnAssignments(admin = {}) {
  return !admin?.isSuperAdmin && !canManageCrmAssignments(admin?.role);
}

function isLeadAssignedToAdmin(lead, admin = {}) {
  const assignedId = normalizeText(lead?.assignedUserId);
  const adminId = normalizeText(admin?.id);
  return Boolean(assignedId) && assignedId === adminId;
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

/**
 * "Mark as Potential Lead" - the stage before sales_qualified.
 *
 * This is a SEPARATE conversion from SalesQualified_Offline, not a replacement
 * for it. A lead marked Potential here can still qualify later and both
 * conversions reach Google; neither cancels the other.
 *
 * Idempotent by design: potentialLeadConversionSent is the guard, so a second
 * press (or a double-click, or a retried request) reports the original result
 * instead of uploading a duplicate.
 */
export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!canAccessCrm(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to update CRM leads." },
      { status: 403 },
    );
  }

  try {
    const leadId = isValidLeadId(params?.id);
    if (!leadId) {
      return NextResponse.json({ success: false, message: "Invalid lead id." }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const clientTypeInput = normalizeCrmKey(body?.clientType);

    await connectToDatabase();
    const crmConfig = await getCrmConfig();
    const lead = await CrmLead.findById(leadId);

    if (!lead) {
      return NextResponse.json({ success: false, message: "Lead not found." }, { status: 404 });
    }
    if (shouldRestrictToOwnAssignments(auth?.admin) && !isLeadAssignedToAdmin(lead, auth.admin)) {
      return NextResponse.json(
        { success: false, message: "You can update only your assigned leads." },
        { status: 403 },
      );
    }

    // The dialog sends the client type it just collected, so the answer and the
    // action land in one request and cannot drift apart.
    if (clientTypeInput) {
      if (!isAllowedClientType(clientTypeInput, crmConfig)) {
        return NextResponse.json(
          { success: false, message: "Selected client type is disabled in CRM settings." },
          { status: 400 },
        );
      }
      if (!isUsableClientType(clientTypeInput)) {
        return NextResponse.json(
          { success: false, message: CLIENT_TYPE_REQUIRED_MESSAGE, code: "client_type_required" },
          { status: 400 },
        );
      }
      if (normalizeCrmKey(lead.clientType) !== clientTypeInput) {
        const previous = normalizeCrmKey(lead.clientType) || "not_specified";
        lead.clientType = clientTypeInput;
        lead.timeline.push(
          toTimelineItem({
            actionType: "client_type_changed",
            title: "Client Type Updated",
            description: `Client type changed from ${previous} to ${clientTypeInput}.`,
            metadata: { from: previous, to: clientTypeInput },
            createdBy: auth.admin.id,
          }),
        );
      }
    }

    // Server-side gate. The UI asks first, but the UI can be bypassed and the
    // money is spent here, not there.
    if (requiresClientTypeForConversion(lead) && !isUsableClientType(lead.clientType)) {
      return NextResponse.json(
        { success: false, message: CLIENT_TYPE_REQUIRED_MESSAGE, code: "client_type_required" },
        { status: 400 },
      );
    }

    // The press is the event, so the press timestamp is the guard - not the
    // upload flag. Uploading happens later, out of band, and a second press
    // while the first is still queued must not create a second conversion.
    if (lead.potentialLeadMarkedAt || lead.potentialLeadConversionSent) {
      return NextResponse.json(
        {
          success: true,
          alreadyMarked: true,
          message: "This lead was already marked as a potential lead.",
          lead: formatCrmLeadPayload(await CrmLead.findById(lead._id).lean()),
        },
        { status: 200 },
      );
    }

    // The press time is the conversion time. Stamp it here so it is identical
    // whether the upload succeeds now or on a later retry.
    const markedAt = new Date();
    if (!lead.potentialLeadMarkedAt) {
      lead.potentialLeadMarkedAt = markedAt;
    }
    lead.timeline.push(
      toTimelineItem({
        actionType: "potential_lead_marked",
        title: "Marked as Potential Lead",
        description: "Lead flagged as a potential lead by sales.",
        metadata: { clientType: normalizeCrmKey(lead.clientType) || "not_specified" },
        createdBy: auth.admin.id,
      }),
    );

    await lead.save();

    // Queues the conversion; it never calls Google from the request path. The
    // drain endpoint uploads it with retries, so a Google outage cannot make an
    // agent wait and cannot lose the conversion.
    const conversion = await reportPotentialLead(lead._id, {
      context: "crm_potential_lead_button",
      markedAt: lead.potentialLeadMarkedAt,
    });

    const updated = await CrmLead.findById(lead._id).lean();

    return NextResponse.json(
      {
        success: true,
        message: conversion?.queued
          ? "Marked as potential lead. Conversion queued for upload to Google Ads."
          : "Marked as potential lead.",
        conversion: {
          queued: Boolean(conversion?.queued),
          reason: conversion?.reason || "",
          value: conversion?.conversionValue ?? null,
          valueMode: conversion?.conversionValueMode || "",
        },
        lead: formatCrmLeadPayload(updated),
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to mark lead as potential.");
  }
}
