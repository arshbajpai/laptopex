import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";

export async function GET(_request, { params }) {
  try {
    const orderNumber =
      typeof params?.orderNumber === "string" ? params.orderNumber.trim().toUpperCase() : "";

    if (!orderNumber) {
      return NextResponse.json(
        { success: false, message: "Invalid order number." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const order = await Order.findOne({ orderNumber }).lean();
    if (!order) {
      return NextResponse.json(
        { success: false, message: "Order not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      order: {
        orderNumber: order.orderNumber,
        products: (order.products || []).map((item) => ({
          title: item.title,
          variation: item.variation || {},
          quantity: item.quantity,
          price: item.price,
        })),
        subtotal: order.subtotal,
        tax: order.tax,
        totalAmount: order.totalAmount,
        payableNow: order.payableNow || 0,
        codConfirmationFee: order.codConfirmationFee || 0,
        paymentMethod: order.paymentMethod || "",
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        customerDetails: {
          name: order.customerDetails?.name || "",
          email: order.customerDetails?.email || "",
          phone: order.customerDetails?.phone || "",
          city: order.customerDetails?.city || "",
        },
        createdAt: order.createdAt,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch order." },
      { status: 500 },
    );
  }
}
