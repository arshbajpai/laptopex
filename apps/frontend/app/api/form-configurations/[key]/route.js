import { NextResponse } from "next/server";
import { normalizeFormConfigurationKey } from "@/config/form-configurations-defaults";
import { getFormConfigurationByKey } from "@/utils/formConfigurationServer";

export async function GET(request, { params }) {
  const key = normalizeFormConfigurationKey(params?.key);
  if (!key) {
    return NextResponse.json(
      { success: false, message: "Form key is required." },
      { status: 400 },
    );
  }

  const form = await getFormConfigurationByKey(key);
  return NextResponse.json({
    success: true,
    form,
  });
}
