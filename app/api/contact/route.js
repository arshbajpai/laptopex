import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import ContactLead from "@/models/ContactLead";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidPhone(value) {
  return /^[0-9+\-\s()]{7,20}$/.test(value);
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

export async function POST(request) {
  try {
    const body = await request.json();

    const name = normalizeText(body?.name);
    const email = normalizeText(body?.email).toLowerCase();
    const phone = normalizeText(body?.phone);
    const subject = normalizeText(body?.subject);
    const message = normalizeText(body?.message);

    if (!name) {
      return NextResponse.json({ success: false, message: "Name is required." }, { status: 400 });
    }
    if (!email || !isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Valid email is required." },
        { status: 400 },
      );
    }
    if (!phone || !isValidPhone(phone)) {
      return NextResponse.json(
        { success: false, message: "Valid phone number is required." },
        { status: 400 },
      );
    }
    if (!message) {
      return NextResponse.json(
        { success: false, message: "Message is required." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    await ContactLead.create({
      name,
      email,
      phone,
      subject,
      message,
      source: "contact-page",
    });

    return NextResponse.json({
      success: true,
      message: "Thank you. We have received your message.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to submit contact form.");
  }
}
