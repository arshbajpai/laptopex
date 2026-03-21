import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import { ORDER_STATUS, PAYMENT_STATUS } from "@/config/model-constants";
import { authorizeAdminRequest } from "@/utils/adminAuth";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeEnumValue(value, allowedValues) {
  if (value === null) {
    return { value: undefined };
  }

  const normalized = value.trim().toLowerCase();
  if (!normalized) {
    return { value: undefined };
  }

  if (!allowedValues.includes(normalized)) {
    return {
      error: `must be one of: ${allowedValues.join(", ")}.`,
    };
  }

  return { value: normalized };
}

function parseDateString(value, fieldName, { endOfDay = false } = {}) {
  if (value === null) {
    return { value: undefined };
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return { value: undefined };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { error: `${fieldName} must be in YYYY-MM-DD format.` };
  }

  const date = new Date(`${trimmed}${endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z"}`);
  if (Number.isNaN(date.getTime())) {
    return { error: `${fieldName} must be a valid date.` };
  }

  return { value: date };
}

function parsePositiveInt(value, fallback, fieldName) {
  if (value === null) {
    return { value: fallback };
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return { error: `${fieldName} must be a positive integer.` };
  }

  return { value: parsed };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const statsMode = searchParams.get("stats")?.trim().toLowerCase() === "true";

    await connectToDatabase();

    if (statsMode) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      const [totalOrders, pendingOrders, totalRevenueAgg, todayRevenueAgg] = await Promise.all([
        Order.countDocuments({}),
        Order.countDocuments({ orderStatus: "pending" }),
        Order.aggregate([
          { $match: { paymentStatus: "paid" } },
          { $group: { _id: null, amount: { $sum: "$totalAmount" } } },
        ]),
        Order.aggregate([
          {
            $match: {
              paymentStatus: "paid",
              createdAt: { $gte: todayStart, $lte: todayEnd },
            },
          },
          { $group: { _id: null, amount: { $sum: "$totalAmount" } } },
        ]),
      ]);

      const totalRevenue = Number(totalRevenueAgg?.[0]?.amount || 0);
      const todayRevenue = Number(todayRevenueAgg?.[0]?.amount || 0);

      return NextResponse.json({
        success: true,
        stats: {
          totalOrders,
          pendingOrders,
          totalRevenue,
          todayRevenue,
        },
      });
    }

    const pageResult = parsePositiveInt(searchParams.get("page"), 1, "page");
    if (pageResult.error) {
      return NextResponse.json(
        { success: false, message: pageResult.error },
        { status: 400 },
      );
    }

    const limitResult = parsePositiveInt(searchParams.get("limit"), DEFAULT_LIMIT, "limit");
    if (limitResult.error) {
      return NextResponse.json(
        { success: false, message: limitResult.error },
        { status: 400 },
      );
    }

    const page = pageResult.value;
    const limit = Math.min(limitResult.value, MAX_LIMIT);
    const skip = (page - 1) * limit;

    const paymentStatusRaw = searchParams.get("paymentStatus");
    const orderStatusRaw = searchParams.get("orderStatus") ?? searchParams.get("status");
    const dateFromRaw = searchParams.get("dateFrom");
    const dateToRaw = searchParams.get("dateTo");
    const searchRaw = searchParams.get("search");

    const filter = {};

    const paymentStatusResult = normalizeEnumValue(paymentStatusRaw, PAYMENT_STATUS);
    if (paymentStatusResult.error) {
      return NextResponse.json(
        { success: false, message: `paymentStatus ${paymentStatusResult.error}` },
        { status: 400 },
      );
    }
    if (paymentStatusResult.value) {
      filter.paymentStatus = paymentStatusResult.value;
    }

    const orderStatusResult = normalizeEnumValue(orderStatusRaw, ORDER_STATUS);
    if (orderStatusResult.error) {
      return NextResponse.json(
        { success: false, message: `orderStatus ${orderStatusResult.error}` },
        { status: 400 },
      );
    }
    if (orderStatusResult.value) {
      filter.orderStatus = orderStatusResult.value;
    }

    const dateFromResult = parseDateString(dateFromRaw, "dateFrom");
    if (dateFromResult.error) {
      return NextResponse.json(
        { success: false, message: dateFromResult.error },
        { status: 400 },
      );
    }

    const dateToResult = parseDateString(dateToRaw, "dateTo", { endOfDay: true });
    if (dateToResult.error) {
      return NextResponse.json(
        { success: false, message: dateToResult.error },
        { status: 400 },
      );
    }

    if (
      dateFromResult.value &&
      dateToResult.value &&
      dateFromResult.value.getTime() > dateToResult.value.getTime()
    ) {
      return NextResponse.json(
        { success: false, message: "dateFrom cannot be greater than dateTo." },
        { status: 400 },
      );
    }

    if (dateFromResult.value || dateToResult.value) {
      filter.createdAt = {};
      if (dateFromResult.value) {
        filter.createdAt.$gte = dateFromResult.value;
      }
      if (dateToResult.value) {
        filter.createdAt.$lte = dateToResult.value;
      }
    }

    const search = typeof searchRaw === "string" ? searchRaw.trim() : "";
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ orderNumber: regex }, { "customerDetails.name": regex }];
    }

    const [orders, totalCount] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);

    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    return NextResponse.json({
      success: true,
      orders,
      totalCount,
      totalPages,
      currentPage: page,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch orders." },
      { status: 500 },
    );
  }
}
