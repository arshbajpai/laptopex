import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";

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

    await connectToDatabase();

    const existingAdmin = await User.exists({ role: "admin" });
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
      role: "admin",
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
