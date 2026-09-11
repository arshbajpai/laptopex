import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  createInventoryActivity,
  handleInventoryDatabaseError,
  loadActiveQcPoints,
  normalizeText,
  refreshUnitQcStatus,
} from "@/utils/inventoryServer";
import { INVENTORY_QC_RESULTS } from "@/utils/inventoryConstants";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

/**
 * Records quality checks against a unit. Only the checkpoints present in the payload
 * are touched, so two people testing different sections do not wipe each other's work.
 * The section/title/mandatory flag are snapshotted onto the result, keeping the unit's
 * QC history readable even after the master list changes.
 */
export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    const body = await request.json();
    const incoming = Array.isArray(body?.results) ? body.results : [];

    if (!itemId) {
      return NextResponse.json(
        { success: false, message: "Inventory unit id is required." },
        { status: 400 },
      );
    }
    if (incoming.length === 0) {
      return NextResponse.json(
        { success: false, message: "No quality checks were submitted." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const [item, activePoints] = await Promise.all([
      InventoryItem.findById(itemId),
      loadActiveQcPoints(),
    ]);

    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory unit not found." }, { status: 404 });
    }
    if (item.status === "sold") {
      return NextResponse.json(
        { success: false, message: "Quality checks of a sold unit cannot be changed." },
        { status: 400 },
      );
    }

    const pointById = new Map(activePoints.map((point) => [point.id, point]));
    const existing = new Map(
      (item.qcResults || []).map((row) => [String(row.qcPointId), row.toObject?.() || row]),
    );

    let changed = 0;
    incoming.forEach((row) => {
      const qcPointId = normalizeText(row?.qcPointId);
      const point = pointById.get(qcPointId);
      if (!point) {
        return;
      }

      const result = normalizeText(row?.result) || "pending";
      if (!INVENTORY_QC_RESULTS.includes(result)) {
        return;
      }

      const previous = existing.get(qcPointId);
      const value = normalizeText(row?.value);
      const remark = normalizeText(row?.remark);
      const unchanged =
        previous &&
        normalizeText(previous.result) === result &&
        normalizeText(previous.value) === value &&
        normalizeText(previous.remark) === remark;

      if (unchanged) {
        return;
      }

      existing.set(qcPointId, {
        qcPointId,
        section: point.section,
        title: point.title,
        isMandatory: point.isMandatory,
        result,
        value: point.expectsValue ? value : "",
        remark,
        // A checkpoint reset to "not checked" should not keep claiming who signed it off.
        checkedBy: result === "pending" ? { id: "", name: "" } : { id: auth.admin.id, name: auth.admin.name },
        checkedAt: result === "pending" ? null : new Date(),
      });
      changed += 1;
    });

    if (changed === 0) {
      return NextResponse.json({ success: true, message: "No changes to save." });
    }

    item.qcResults = Array.from(existing.values());
    const summary = await refreshUnitQcStatus(item, activePoints);

    await createInventoryActivity({
      itemId: item._id,
      type: "qc_recorded",
      title: `Quality check updated (${changed} point${changed > 1 ? "s" : ""})`,
      description: summary.canMarkReady
        ? "All mandatory checks are clear - this unit can be marked ready for sale."
        : `${summary.blocking.length} mandatory check(s) still blocking ready for sale.`,
      actor: auth.admin,
      metadata: {
        serialNumber: item.serialNumber,
        qcStatus: summary.qcStatus,
        mandatoryDone: summary.mandatoryDone,
        mandatoryTotal: summary.mandatoryTotal,
      },
    });

    return NextResponse.json({
      success: true,
      message: `${changed} quality check(s) saved.`,
      qcSummary: summary,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to save the quality checks.");
  }
}
