import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { ADMIN_ROLE_IDS, ROLE_IDS } from "@/config/user-access";
import { PASSWORD_RULES_TEXT, isStrongPassword } from "@/utils/passwords";

export async function POST(request) {
  try {
    const body = await request.json();
    const name = body?.name?.trim();
    const email = body?.email?.toLowerCase()?.trim();
    const password = body?.password;

    if (!name || !email || !password) {
      return NextResponse.json(
        { success: false, message: "Name, email and password are required." },
        { status: 400 },
      );
    }

    if (!isStrongPassword(password)) {
      return NextResponse.json(
        { success: false, message: PASSWORD_RULES_TEXT },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const existingAdmin = await User.exists({
      role: { $in: ADMIN_ROLE_IDS },
      isActive: { $ne: false },
      $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
    });
    if (existingAdmin) {
      return NextResponse.json(
        { success: false, message: "Admin already exists." },
        { status: 403 },
      );
    }

    const existingUser = await User.exists({ email });
    if (existingUser) {
      return NextResponse.json(
        { success: false, message: "Email already in use." },
        { status: 409 },
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name,
      email,
      password: hashedPassword,
      role: ROLE_IDS.superAdmin,
      status: "active",
      isActive: true,
    });

    return NextResponse.json(
      { success: true, message: "Admin registered successfully." },
      { status: 201 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Email already in use." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Registration failed." },
      { status: 500 },
    );
  }
}
