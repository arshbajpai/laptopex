"use client";
import { useEffect, useState } from "react";
import { readLocationFromCookies, getLocationUpdatedEventName } from "@/utils/locationClient";

const STATES = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"];

export default function LeadCaptureDetails() {
  const [location, setLocation] = useState({ state: "", city: "", locationSource: "" });
  useEffect(() => {
    const load = () => setLocation(old => old.locationSource === "manual" ? old : { ...old, ...(readLocationFromCookies() || {}) });
    load(); window.addEventListener(getLocationUpdatedEventName(), load);
    return () => window.removeEventListener(getLocationUpdatedEventName(), load);
  }, []);
  return <div className="col-span-full space-y-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800">
    <label className="block">Your state / delivery location
      <select name="capture_state" value={location.state} onChange={e => setLocation({ state: e.target.value, city: "", locationSource: "manual" })} className="mt-1 block min-h-11 w-full rounded border border-slate-300 bg-white px-2 text-slate-900">
        <option value="">Select state (optional)</option>{STATES.map(state => <option key={state}>{state}</option>)}
      </select>
    </label>
    <input type="hidden" name="capture_city" value={location.city || ""} />
    <input type="hidden" name="capture_pincode" value={location.pincode || ""} />
    <input type="hidden" name="capture_location_source" value={location.locationSource || ""} />
    <label className="flex cursor-pointer items-start gap-2 leading-5"><input type="checkbox" name="whatsapp_consent" className="mt-1 h-4 w-4 shrink-0" />
      <span>I agree to receive WhatsApp messages from LaptopEx about this enquiry. I can opt out anytime.</span>
    </label>
  </div>;
}
