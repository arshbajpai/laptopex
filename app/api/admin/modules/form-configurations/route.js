import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import FormConfiguration from "@/models/FormConfiguration";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  canConfigureFormConfiguration,
} from "@/config/user-access";
import {
  ensureValidFormConfiguration,
  getDefaultFormConfigurationList,
  normalizeFormConfigurationDoc,
} from "@/utils/formConfigurationPayload";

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

function ensurePermission(auth) {
  if (auth.error) {
    return auth.error;
  }
  if (!canConfigureFormConfiguration(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to configure forms." },
      { status: 403 },
    );
  }
  return null;
}

async function ensureDefaultForms() {
  const defaults = getDefaultFormConfigurationList();
  for (const defaultForm of defaults) {
    await FormConfiguration.findOneAndUpdate(
      { key: defaultForm.key },
      {
        $setOnInsert: {
          key: defaultForm.key,
          name: defaultForm.name,
          description: defaultForm.description,
          source: defaultForm.source,
          enabled: defaultForm.enabled,
          redirectPath: defaultForm.redirectPath,
          submitLabel: defaultForm.submitLabel,
          submittingLabel: defaultForm.submittingLabel,
          successMessage: defaultForm.successMessage,
          content: defaultForm.content,
          fields: defaultForm.fields,
          emailNotifications: defaultForm.emailNotifications,
        },
      },
      { upsert: true, returnDocument: "before" },
    );

    await FormConfiguration.updateOne(
      { key: defaultForm.key, emailNotifications: { $exists: false } },
      {
        $set: {
          emailNotifications: defaultForm.emailNotifications,
        },
      },
    );
  }
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    await connectToDatabase();
    await ensureDefaultForms();

    const docs = await FormConfiguration.find({}).sort({ name: 1, key: 1 }).lean();

    return NextResponse.json({
      success: true,
      forms: docs.map((doc) => normalizeFormConfigurationDoc(doc)),
    });
  } catch (error) {
    return handleDatabaseError(error, "Failed to load form configurations.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensurePermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const payloadResult = ensureValidFormConfiguration(body?.form || {});
    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const form = payloadResult.value;
    const updated = await FormConfiguration.findOneAndUpdate(
      { key: form.key },
      {
        $set: {
          name: form.name,
          description: form.description,
          source: form.source,
          enabled: form.enabled,
          redirectPath: form.redirectPath,
          submitLabel: form.submitLabel,
          submittingLabel: form.submittingLabel,
          successMessage: form.successMessage,
          content: form.content,
          fields: form.fields,
          emailNotifications: form.emailNotifications,
          updatedByUserId: auth?.admin?.id || null,
        },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Form configuration saved successfully.",
      form: normalizeFormConfigurationDoc(updated),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to save form configuration.");
  }
}
