import { serialize } from "cookie";
import { NextResponse } from "next/server";

const ADMIN_COOKIE_DOMAIN = String(process.env.ADMIN_COOKIE_DOMAIN || "").trim() || undefined;

export async function POST() {
  const response = NextResponse.json({
    success: true,
    message: "Logout successful.",
  });

  response.headers.append(
    "Set-Cookie",
    serialize("admin_token", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      expires: new Date(0),
      maxAge: 0,
      path: "/",
      ...(ADMIN_COOKIE_DOMAIN ? { domain: ADMIN_COOKIE_DOMAIN } : {}),
    }),
  );

  return response;
}
