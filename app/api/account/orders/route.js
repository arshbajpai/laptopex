import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import { getCustomerFromRequest } from "@/utils/customerAuth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const customer = await getCustomerFromRequest(request);
    if (!customer) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 },
      );
    }

    await connectToDatabase();

    const customerEmail = String(customer.email || "")
      .trim()
      .toLowerCase();

    const query = customer?._id
      ? {
          $or: [{ customerUserId: customer._id }, { "customerDetails.email": customerEmail }],
        }
      : { "customerDetails.email": customerEmail };

    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .select(
        "orderNumber totalAmount paymentMethod paymentStatus orderStatus createdAt products",
      )
      .lean();

    return NextResponse.json(
      {
        success: true,
        orders: orders.map((order) => ({
          id: order._id?.toString() || "",
          orderNumber: order.orderNumber || "",
          totalAmount: Number(order.totalAmount) || 0,
          paymentMethod: order.paymentMethod || "",
          paymentStatus: order.paymentStatus || "",
          orderStatus: order.orderStatus || "",
          createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : "",
          itemCount: Array.isArray(order.products)
            ? order.products.reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0)
            : 0,
        })),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Failed to load orders.",
      },
      { status: 500 },
    );
  }
}

