import { NextResponse } from "next/server";
import { getCustomerFromRequest, toPublicCustomer } from "@/utils/customerAuth";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const user = await getCustomerFromRequest(request);

    if (!user) {
      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
        },
        { status: 200 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        user: toPublicCustomer(user),
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      {
        success: true,
        authenticated: false,
        user: null,
      },
      { status: 200 },
    );
  }
}

