import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import TeamDiscussionDeviceToken from "@/models/TeamDiscussionDeviceToken";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { toObjectId } from "@/utils/teamDiscussion";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const userObjectId = toObjectId(auth?.admin?.id);
    if (!userObjectId) {
      return NextResponse.json({ success: false, message: "Invalid user." }, { status: 400 });
    }

    const token = normalizeText(body?.token);
    const deviceId = normalizeText(body?.deviceId);

    const filter = {
      userId: userObjectId,
      isActive: true,
    };
    if (token) {
      filter.token = token;
    } else if (deviceId) {
      filter.deviceId = deviceId;
    }

    await TeamDiscussionDeviceToken.updateMany(
      filter,
      {
        $set: {
          isActive: false,
          lastSeenAt: new Date(),
        },
      },
    );

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, message: "Logout failed." },
      { status: 500 },
    );
  }
}
