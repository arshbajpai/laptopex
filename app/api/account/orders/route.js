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
        "orderNumber totalAmount paymentMethod paymentStatus orderStatus createdAt updatedAt trackingId courierName products customerDetails",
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
          trackingId: order.trackingId || "",
          courierName: order.courierName || "",
          createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : "",
          updatedAt: order.updatedAt ? new Date(order.updatedAt).toISOString() : "",
          customerDetails: {
            name: order?.customerDetails?.name || "",
            email: order?.customerDetails?.email || "",
            phone: order?.customerDetails?.phone || "",
            address: order?.customerDetails?.address || "",
            city: order?.customerDetails?.city || "",
            pincode: order?.customerDetails?.pincode || "",
          },
          products: Array.isArray(order.products)
            ? order.products.map((item) => ({
                title: item?.title || "",
                quantity: Number(item?.quantity) || 0,
                price: Number(item?.price) || 0,
                variation: item?.variation || {},
              }))
            : [],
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
