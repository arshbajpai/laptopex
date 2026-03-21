import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Order from "@/models/Order";
import { getCustomerFromRequest } from "@/utils/customerAuth";

export const dynamic = "force-dynamic";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function normalizePincode(value) {
  return normalizeText(value).replace(/\D/g, "").slice(0, 6);
}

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

    const customerEmail = normalizeEmail(customer.email);
    const query = customer?._id
      ? {
          $or: [{ customerUserId: customer._id }, { "customerDetails.email": customerEmail }],
        }
      : { "customerDetails.email": customerEmail };

    const latestOrder = await Order.findOne(query)
      .sort({ createdAt: -1 })
      .select("customerDetails")
      .lean();

    const orderDetails = latestOrder?.customerDetails || {};
    return NextResponse.json(
      {
        success: true,
        profile: {
          name: normalizeText(customer.name) || normalizeText(orderDetails.name),
          email: normalizeEmail(customer.email) || normalizeEmail(orderDetails.email),
          phone: normalizeText(customer.phone) || normalizeText(orderDetails.phone),
          address: normalizeText(orderDetails.address),
          city: normalizeText(orderDetails.city),
          pincode: normalizePincode(orderDetails.pincode),
        },
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load checkout profile." },
      { status: 500 },
    );
  }
}
