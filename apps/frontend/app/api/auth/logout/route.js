import { NextResponse } from "next/server";
import { clearCustomerAuthCookie } from "@/utils/customerAuth";

export async function POST() {
  const response = NextResponse.json(
    {
      success: true,
      message: "Logout successful.",
    },
    { status: 200 },
  );

  clearCustomerAuthCookie(response);
  return response;
}

