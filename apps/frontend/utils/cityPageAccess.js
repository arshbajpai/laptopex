import { verifyToken } from "@/utils/auth";
import { getRendererTemplateKeyByTemplateId } from "@/config/city-page-cms";
import { isAdminRole } from "@/config/user-access";

export function isAdminTokenPayload(payload) {
  return Boolean(payload && isAdminRole(payload.role));
}

export function isAdminRequestFromNextRequest(request) {
  const token = request.cookies.get("admin_token")?.value;
  const decoded = verifyToken(token);
  return isAdminTokenPayload(decoded);
}

export function isAdminRequestFromCookieStore(cookieStore) {
  const token = cookieStore.get("admin_token")?.value;
  const decoded = verifyToken(token);
  return isAdminTokenPayload(decoded);
}

export function toRenderableCityPage(cityPageDoc) {
  if (!cityPageDoc) {
    return null;
  }

  const id = cityPageDoc?._id ? String(cityPageDoc._id) : "";

  const templateKey =
    cityPageDoc.templateKey || getRendererTemplateKeyByTemplateId(cityPageDoc.templateId) || "";

  return {
    ...cityPageDoc,
    _id: id,
    id,
    templateKey,
    datasets: cityPageDoc.datasets || {},
    content: cityPageDoc.content || {},
    happyCustomersPriorityCity: cityPageDoc.happyCustomersPriorityCity || "",
    seo: cityPageDoc.seo || {},
  };
}
