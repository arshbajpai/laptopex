import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryProcurement from "@/models/InventoryProcurement";
import InventoryWarrantyPlan from "@/models/InventoryWarrantyPlan";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  asPositiveMoney,
  handleInventoryDatabaseError,
  normalizeProcurementDoc,
  normalizeText,
  toFiniteNumber,
} from "@/utils/inventoryServer";
import { calculateLine, calculateProcurementTotals } from "@/utils/inventoryProcurement";
import { INVENTORY_CUSTOMER_TYPES, INVENTORY_DISCOUNT_TYPES } from "@/utils/inventoryConstants";

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

async function generateProcurementNumber() {
  const year = new Date().getFullYear();
  const [latest] = await InventoryProcurement.aggregate([
    { $match: { procurementNumber: { $regex: `^PRC-${year}-\\d+$` } } },
    {
      $project: {
        sequence: { $toInt: { $arrayElemAt: [{ $split: ["$procurementNumber", "-"] }, 2] } },
      },
    },
    { $sort: { sequence: -1 } },
    { $limit: 1 },
  ]);

  const next = (Number(latest?.sequence) || 0) + 1;
  return `PRC-${year}-${String(next).padStart(4, "0")}`;
}

function buildCustomer(input) {
  const type = normalizeText(input?.type);
  return {
    name: normalizeText(input?.name),
    type: INVENTORY_CUSTOMER_TYPES.includes(type) ? type : "individual",
    companyName: normalizeText(input?.companyName),
    mobile: normalizeText(input?.mobile),
    email: normalizeText(input?.email).toLowerCase(),
    gstNumber: normalizeText(input?.gstNumber).toUpperCase(),
    deliveryAddress: normalizeText(input?.deliveryAddress),
    billingAddress: normalizeText(input?.billingAddress) || normalizeText(input?.deliveryAddress),
  };
}

/**
 * Turns the submitted lines into stored lines, snapshotting the warranty wording so a
 * procurement already sent to a customer keeps reading the way it was sent, even after
 * the warranty master is edited.
 */
async function buildLines(input) {
  const rows = Array.isArray(input) ? input : [];
  if (rows.length === 0) {
    return { error: "Add at least one laptop to the procurement." };
  }

  const planIds = rows.map((row) => normalizeText(row?.warrantyPlanId)).filter(Boolean);
  const plans = planIds.length
    ? await InventoryWarrantyPlan.find({ _id: { $in: planIds } }).select("title description").lean()
    : [];
  const planById = new Map(plans.map((plan) => [String(plan._id), plan]));

  const lines = [];
  for (const row of rows) {
    const modelName = normalizeText(row?.modelName);
    if (!modelName) {
      return { error: "Every line needs a laptop model." };
    }

    const discountType = normalizeText(row?.discountType);
    const planId = normalizeText(row?.warrantyPlanId);
    const plan = planId ? planById.get(planId) : null;

    const draft = {
      laptopModelId: normalizeText(row?.laptopModelId) || null,
      modelName,
      ram: normalizeText(row?.ram),
      storage: normalizeText(row?.storage),
      quantity: Math.max(1, Math.trunc(toFiniteNumber(row?.quantity, 1))),
      unitPrice: asPositiveMoney(row?.unitPrice),
      discountType: INVENTORY_DISCOUNT_TYPES.includes(discountType) ? discountType : "amount",
      discountValue: asPositiveMoney(row?.discountValue),
      warrantyPlanId: plan ? plan._id : null,
      warrantyTitle: plan ? normalizeText(plan.title) : "",
      warrantyDescription: plan ? normalizeText(plan.description) : "",
      includesBag: Boolean(row?.includesBag),
      includesCharger: row?.includesCharger !== false,
      includesMouse: Boolean(row?.includesMouse),
      notes: normalizeText(row?.notes),
      availableAtCreation: Math.max(0, Math.trunc(toFiniteNumber(row?.availableAtCreation, 0))),
    };

    const computed = calculateLine(draft);
    lines.push({ ...draft, lineDiscount: computed.lineDiscount, lineTotal: computed.lineTotal });
  }

  return { lines };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const url = new URL(request.url);
    const search = normalizeText(url.searchParams.get("search"));
    const gstType = normalizeText(url.searchParams.get("gstType"));

    await connectToDatabase();

    const query = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { procurementNumber: { $regex: escaped, $options: "i" } },
        { "customer.name": { $regex: escaped, $options: "i" } },
        { "customer.companyName": { $regex: escaped, $options: "i" } },
        { "customer.mobile": { $regex: escaped, $options: "i" } },
      ];
    }
    if (gstType === "gst") {
      query.withGst = true;
    }
    if (gstType === "non_gst") {
      query.withGst = { $ne: true };
    }

    const rows = await InventoryProcurement.find(query).sort({ createdAt: -1 }).limit(300).lean();
    return NextResponse.json({ success: true, rows: rows.map(normalizeProcurementDoc) });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load procurements.");
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    await connectToDatabase();

    const customer = buildCustomer(body?.customer);
    if (!customer.name) {
      return NextResponse.json({ success: false, message: "Customer name is required." }, { status: 400 });
    }
    if (customer.type === "corporate" && !customer.companyName) {
      return NextResponse.json(
        { success: false, message: "Company name is required for a corporate customer." },
        { status: 400 },
      );
    }

    const withGst = Boolean(body?.withGst);
    const { lines, error: lineError } = await buildLines(body?.lines);
    if (lineError) {
      return NextResponse.json({ success: false, message: lineError }, { status: 400 });
    }

    const totals = calculateProcurementTotals(lines, withGst);
    const procurementNumber = await generateProcurementNumber();

    const created = await InventoryProcurement.create({
      procurementNumber,
      customer,
      withGst,
      gstPercent: totals.gstPercent,
      lines,
      notes: normalizeText(body?.notes),
      subTotal: totals.subTotal,
      totalDiscount: totals.totalDiscount,
      taxableAmount: totals.taxableAmount,
      gstAmount: totals.gstAmount,
      grandTotal: totals.grandTotal,
      totalQuantity: totals.totalQuantity,
      createdBy: { id: auth.admin.id, name: auth.admin.name },
    });

    return NextResponse.json({
      success: true,
      message: `Procurement ${procurementNumber} created.`,
      procurement: normalizeProcurementDoc(created.toObject()),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "That procurement number was just taken. Please try again." },
        { status: 409 },
      );
    }
    return databaseErrorResponse(error, "Failed to create the procurement.");
  }
}
