import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      success: false,
      message: "Server-side IP lookup is disabled. Use client-side IP provider lookup.",
      location: null,
    },
    { status: 200 },
  );
}
