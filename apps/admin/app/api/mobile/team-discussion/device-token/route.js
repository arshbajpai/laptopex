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
    if (!token || token.length < 20) {
      return NextResponse.json(
        { success: false, message: "Valid FCM token is required." },
        { status: 400 },
      );
    }

    const platform = normalizeText(body?.platform).toLowerCase() || "android";
    const providerRaw = normalizeText(body?.provider).toLowerCase();
    const provider =
      platform === "android" || providerRaw === "android" || providerRaw === "gcm"
        ? "fcm"
        : providerRaw || "fcm";
    const deviceId = normalizeText(body?.deviceId);
    const now = new Date();

    await TeamDiscussionDeviceToken.updateOne(
      { token },
      {
        $set: {
          userId: userObjectId,
          token,
          provider,
          platform,
          deviceId,
          appVersion: normalizeText(body?.appVersion),
          buildNumber: normalizeText(body?.buildNumber),
          brand: normalizeText(body?.brand),
          model: normalizeText(body?.model),
          osVersion: normalizeText(body?.osVersion),
          lastSeenAt: now,
          isActive: true,
          lastError: "",
        },
      },
      { upsert: true },
    );

    if (deviceId) {
      await TeamDiscussionDeviceToken.updateMany(
        {
          userId: userObjectId,
          provider,
          platform,
          deviceId,
          token: { $ne: token },
          isActive: true,
        },
        {
          $set: {
            isActive: false,
            lastSeenAt: now,
          },
        },
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to register notification token." },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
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
    if (!token && !deviceId) {
      return NextResponse.json(
        { success: false, message: "Token or device id is required." },
        { status: 400 },
      );
    }

    const filter = {
      userId: userObjectId,
      isActive: true,
    };
    if (token) {
      filter.token = token;
    } else {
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
      { success: false, message: "Failed to remove notification token." },
      { status: 500 },
    );
  }
}
