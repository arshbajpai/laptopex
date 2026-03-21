import connectToDatabase from "@/lib/mongodb";
import FormConfiguration from "@/models/FormConfiguration";
import {
  cloneDefaultFormConfiguration,
  normalizeFormConfigurationKey,
} from "@/config/form-configurations-defaults";
import { normalizeFormConfigurationDoc } from "@/utils/formConfigurationPayload";

export async function getFormConfigurationByKey(formKey) {
  const key = normalizeFormConfigurationKey(formKey);
  if (!key) {
    return normalizeFormConfigurationDoc(cloneDefaultFormConfiguration("contact-page-form"));
  }

  try {
    await connectToDatabase();
    const doc = await FormConfiguration.findOne({ key }).lean();
    if (!doc) {
      return normalizeFormConfigurationDoc(cloneDefaultFormConfiguration(key));
    }
    return normalizeFormConfigurationDoc(doc);
  } catch {
    return normalizeFormConfigurationDoc(cloneDefaultFormConfiguration(key));
  }
}
