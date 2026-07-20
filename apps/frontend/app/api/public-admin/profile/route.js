import { NextResponse } from "next/server";

function getAdminInternalBaseUrl() {
  return String(process.env.ADMIN_INTERNAL_BASE_URL || "http://127.0.0.1:3004").replace(/\/+$/, "");
}

function emptyProfileResponse() {
  return NextResponse.json(
    {
      success: false,
      canEdit: false,
      profile: null,
    },
    { status: 200 },
  );
}

export async function GET(request) {
  const adminToken = request.cookies.get("admin_token")?.value || "";
  if (!adminToken) {
    return emptyProfileResponse();
  }

  try {
    const response = await fetch(`${getAdminInternalBaseUrl()}/api/admin/profile`, {
      method: "GET",
      cache: "no-store",
      headers: {
        cookie: `admin_token=${encodeURIComponent(adminToken)}`,
      },
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok || !payload?.success || !payload?.profile) {
      return emptyProfileResponse();
    }

    return NextResponse.json(
      {
        success: true,
        canEdit: true,
        profile: payload.profile,
      },
      { status: 200 },
    );
  } catch {
    return emptyProfileResponse();
  }
}
