// Keep the same submission ID for a retry of the same form contents.
export function readLeadCaptureDetails(form) {
  const data = new FormData(form);
  const signature = JSON.stringify([...form.elements]
    .filter(field => !/recaptcha/i.test(field.name || "") && !["submit", "button"].includes(field.type))
    .map(field => [field.name || field.id || field.type, field.type === "checkbox" || field.type === "radio" ? field.checked : field.value]));
  if (form.dataset.captureSignature !== signature) {
    form.dataset.captureSignature = signature;
    form.dataset.captureSubmission = `lapx-${crypto.randomUUID()}`;
  }
  return {
    submission_id: form.dataset.captureSubmission,
    whatsapp_consent: data.get("whatsapp_consent") === "on",
    location: {
      state: String(data.get("capture_state") || ""),
      city: String(data.get("capture_city") || ""),
      pincode: String(data.get("capture_pincode") || ""),
      country: String(data.get("capture_state") || "") ? "India" : "",
      country_code: String(data.get("capture_state") || "") ? "IN" : "",
      locationSource: String(data.get("capture_location_source") || ""),
    },
  };
}
