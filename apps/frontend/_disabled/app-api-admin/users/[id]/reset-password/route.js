import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { sendAdminPasswordResetEmail } from "@/utils/adminUserEmail";
import { PASSWORD_RULES_TEXT, generateRandomPassword, isStrongPassword } from "@/utils/passwords";
import { ADMIN_ROLE_IDS, normalizeRoleId } from "@/config/user-access";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function POST(request, context) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  if (!auth.admin.isSuperAdmin) {
    return NextResponse.json(
      { success: false, message: "Only Super Admin can reset passwords." },
      { status: 403 },
    );
  }

  try {
    const params = await Promise.resolve(context?.params);
    const userId = params?.id;
    if (!userId) {
      return NextResponse.json({ success: false, message: "User id is required." }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const mode = normalizeText(body?.mode).toLowerCase() || "generate";
    const manualPassword = String(body?.password || "");

    await connectToDatabase();

    const user = await User.findById(userId);
    if (!user || !ADMIN_ROLE_IDS.includes(normalizeRoleId(user.role))) {
      return NextResponse.json({ success: false, message: "User not found." }, { status: 404 });
    }

    let nextPassword = "";
    if (mode === "manual") {
      if (!manualPassword) {
        return NextResponse.json(
          { success: false, message: "Password is required for manual reset." },
          { status: 400 },
        );
      }

      if (!isStrongPassword(manualPassword)) {
        return NextResponse.json(
          { success: false, message: PASSWORD_RULES_TEXT },
          { status: 400 },
        );
      }
      nextPassword = manualPassword;
    } else {
      nextPassword = generateRandomPassword(12);
    }

    const hashedPassword = await bcrypt.hash(nextPassword, 10);
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password: hashedPassword,
          passwordResetTokenHash: "",
          passwordResetExpiresAt: null,
          updatedAt: new Date(),
        },
      },
    );

    const emailResult = await sendAdminPasswordResetEmail({
      email: user.email,
      name: user.name,
      password: nextPassword,
    });

    return NextResponse.json(
      {
        success: true,
        message: emailResult?.sent
          ? "Password reset successfully. Email sent to user."
          : "Password reset successfully, but email delivery failed.",
        generatedPassword: mode === "generate" ? nextPassword : "",
        emailSent: Boolean(emailResult?.sent),
        emailError: emailResult?.sent ? "" : emailResult?.reason || "",
      },
      { status: 200 },
    );
  } catch (error) {
    if (error?.name === "CastError") {
      return NextResponse.json(
        { success: false, message: "Invalid user id." },
        { status: 400 },
      );
    }

    if (error?.name === "ValidationError") {
      const firstError = Object.values(error.errors || {})[0];
      const message = normalizeText(firstError?.message) || "Validation failed.";
      return NextResponse.json(
        { success: false, message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to reset password." },
      { status: 500 },
    );
  }
}
