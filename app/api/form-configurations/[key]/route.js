import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import FormConfiguration from "@/models/FormConfiguration";
import {
  cloneDefaultFormConfiguration,
  normalizeFormConfigurationKey,
} from "@/config/form-configurations-defaults";
import { normalizeFormConfigurationDoc } from "@/utils/formConfigurationPayload";

export async function GET(request, { params }) {
  const key = normalizeFormConfigurationKey(params?.key);
  if (!key) {
    return NextResponse.json(
      { success: false, message: "Form key is required." },
      { status: 400 },
    );
  }

  try {
    await connectToDatabase();
    const doc = await FormConfiguration.findOne({ key }).lean();
    if (!doc) {
      return NextResponse.json({
        success: true,
        form: normalizeFormConfigurationDoc(cloneDefaultFormConfiguration(key)),
      });
    }

    return NextResponse.json({
      success: true,
      form: normalizeFormConfigurationDoc(doc),
    });
  } catch {
    return NextResponse.json({
      success: true,
      form: normalizeFormConfigurationDoc(cloneDefaultFormConfiguration(key)),
    });
  }
}
