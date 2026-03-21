import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { getCustomerFromRequest, toPublicCustomer } from "@/utils/customerAuth";
import {
  formatIndianMobileWithCode,
  mapRfidToCustomerFromRequest,
  normalizeIndianMobileDigits,
} from "@/utils/customerRfidMapping";

export const dynamic = "force-dynamic";

function normalizeText(value) {
  return String(value || "").trim();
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

    return NextResponse.json(
      {
        success: true,
        user: toPublicCustomer(customer),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to load profile." },
      { status: 500 },
    );
  }
}

export async function PATCH(request) {
  try {
    const customer = await getCustomerFromRequest(request);
    if (!customer) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestedName = normalizeText(body?.name).slice(0, 120);
    const phoneDigits = normalizeIndianMobileDigits(body?.phoneDigits || body?.phone);

    if (!phoneDigits) {
      return NextResponse.json(
        { success: false, message: "Enter a valid 10 digit mobile number." },
        { status: 400 },
      );
    }

    const mobileNumber = formatIndianMobileWithCode(phoneDigits);
    if (!mobileNumber) {
      return NextResponse.json(
        { success: false, message: "Enter a valid 10 digit mobile number." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const updatePayload = {
      phone: mobileNumber,
      mobileNumber,
    };

    if (requestedName) {
      updatePayload.name = requestedName;
    }

    const updatedUser = await User.findByIdAndUpdate(
      customer._id,
      { $set: updatePayload },
      { new: true },
    )
      .select(
        "_id name email phone mobileNumber profilePicture loginType emailVerifiedAt lastLoginAt role status isActive",
      )
      .lean();

    if (!updatedUser) {
      return NextResponse.json(
        { success: false, message: "User not found." },
        { status: 404 },
      );
    }

    try {
      await mapRfidToCustomerFromRequest({
        request,
        user: updatedUser,
        source: "profile_update",
      });
    } catch (mappingError) {
      console.error("[account-profile] RFID mapping failed:", mappingError);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Profile updated successfully.",
        user: toPublicCustomer(updatedUser),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to update profile." },
      { status: 500 },
    );
  }
}
