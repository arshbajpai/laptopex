import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import { ORDER_STATUS, PAYMENT_STATUS } from "@/config/model-constants";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  sendOrderStatusUpdateEmail,
  sendPaymentStatusUpdateEmail,
} from "@/utils/orderNotificationEmail";
import { isValidObjectId } from "@/utils/productPayload";
import { syncOrderCrmQualification } from "@/utils/crmLead";

function getOrderId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

function normalizeOptionalString(value, fieldName) {
  if (typeof value !== "string") {
    return { error: `${fieldName} must be a string.` };
  }

  return { value: value.trim() };
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getOrderId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid order id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const order = await Order.findById(id).lean();
    if (!order) {
      return NextResponse.json(
        { success: false, message: "Order not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, order });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch order." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getOrderId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid order id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const update = {};

    if (body.paymentStatus !== undefined) {
      if (!PAYMENT_STATUS.includes(body.paymentStatus)) {
        return NextResponse.json(
          {
            success: false,
            message: `paymentStatus must be one of: ${PAYMENT_STATUS.join(", ")}.`,
          },
          { status: 400 },
        );
      }
      update.paymentStatus = body.paymentStatus;
    }

    if (body.orderStatus !== undefined) {
      if (!ORDER_STATUS.includes(body.orderStatus)) {
        return NextResponse.json(
          {
            success: false,
            message: `orderStatus must be one of: ${ORDER_STATUS.join(", ")}.`,
          },
          { status: 400 },
        );
      }
      update.orderStatus = body.orderStatus;
    }

    if (body.trackingId !== undefined) {
      const result = normalizeOptionalString(body.trackingId, "trackingId");
      if (result.error) {
        return NextResponse.json({ success: false, message: result.error }, { status: 400 });
      }
      update.trackingId = result.value;
    }

    if (body.courierName !== undefined) {
      const result = normalizeOptionalString(body.courierName, "courierName");
      if (result.error) {
        return NextResponse.json({ success: false, message: result.error }, { status: 400 });
      }
      update.courierName = result.value;
    }

    const notesValue =
      body.adminNotes !== undefined ? body.adminNotes : body.internalNotes;
    const notesFieldName =
      body.adminNotes !== undefined ? "adminNotes" : "internalNotes";

    if (notesValue !== undefined) {
      const result = normalizeOptionalString(notesValue, notesFieldName);
      if (result.error) {
        return NextResponse.json({ success: false, message: result.error }, { status: 400 });
      }
      update.internalNotes = result.value;
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "At least one field is required: paymentStatus, orderStatus, trackingId, courierName, or adminNotes.",
        },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const existingOrder = await Order.findById(id).lean();
    if (!existingOrder) {
      return NextResponse.json(
        { success: false, message: "Order not found." },
        { status: 404 },
      );
    }

    const order = await Order.findByIdAndUpdate(id, { $set: update }, { returnDocument: "after" }).lean();
    const paymentStatusChanged =
      update.paymentStatus !== undefined && update.paymentStatus !== existingOrder.paymentStatus;
    const orderStatusChanged =
      update.orderStatus !== undefined && update.orderStatus !== existingOrder.orderStatus;
    const logisticsChanged =
      update.trackingId !== undefined ||
      update.courierName !== undefined;

    try {
      if (orderStatusChanged) {
        await syncOrderCrmQualification({
          orderId: order?._id?.toString?.() || "",
          orderNumber: order?.orderNumber || "",
          orderValue: Number(order?.totalAmount) || 0,
          orderStatus: order?.orderStatus || "",
          mobile: order?.customerDetails?.phone || "",
        });
      }
      if (paymentStatusChanged) {
        await sendPaymentStatusUpdateEmail(order);
      }
      if (orderStatusChanged || logisticsChanged) {
        await sendOrderStatusUpdateEmail(order);
      }
    } catch {
      // Do not block admin order updates on email failures.
    }

    return NextResponse.json({
      success: true,
      message: "Order updated successfully.",
      order: {
        ...order,
        adminNotes: order.adminNotes ?? order.internalNotes ?? "",
      },
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update order." },
      { status: 500 },
    );
  }
}
