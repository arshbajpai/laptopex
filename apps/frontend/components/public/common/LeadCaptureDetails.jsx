"use client";
import { useEffect, useState } from "react";
import { readLocationFromCookies, getLocationUpdatedEventName } from "@/utils/locationClient";

export default function LeadCaptureDetails() {
  const [location, setLocation] = useState({ state: "", city: "", locationSource: "" });
  useEffect(() => {
    const load = () => setLocation(old => ({ ...old, ...(readLocationFromCookies() || {}) }));
    load(); window.addEventListener(getLocationUpdatedEventName(), load);
    return () => window.removeEventListener(getLocationUpdatedEventName(), load);
  }, []);
  return <div className="col-span-full space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800">
    <input type="hidden" name="capture_state" value={location.state || ""} />
    <input type="hidden" name="capture_city" value={location.city || ""} />
    <input type="hidden" name="capture_pincode" value={location.pincode || ""} />
    <input type="hidden" name="capture_location_source" value={location.locationSource || ""} />
    <label className="flex cursor-pointer items-start gap-2 leading-5"><input type="checkbox" name="whatsapp_consent" className="mt-1 h-4 w-4 shrink-0" />
      <span>I agree to receive WhatsApp messages from LaptopEx about this enquiry. I can opt out anytime.</span>
    </label>
  </div>;
}
