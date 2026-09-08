/**
 * Conversion custom variable name -> numeric id.
 *
 * The Data Manager API's published contract describes CustomVariable.variable
 * as "the name of the custom variable to set", and says an unknown one "will be
 * ignored". Both halves of that are misleading. Sending the name produces:
 *
 *   "String is not a valid number." at events[0].custom_variables[N].variable
 *
 * on every ingest, and the variable does not arrive. All three variables exist
 * on the account and are ENABLED under exactly these names, so "not found" was
 * never the explanation - the field wants the numeric id.
 *
 * Established by scripts/probe-custom-variable-shape.mjs, which sends four
 * candidate shapes with validateOnly and compares the warnings:
 *
 *   no customVariables      -> no warnings   (baseline)
 *   variable = name         -> 3 warnings
 *   variable = numeric id   -> no warnings   <- this one
 *   variable = resource name-> warning
 *
 * Ids come from:
 *   SELECT conversion_custom_variable.id, conversion_custom_variable.name,
 *          conversion_custom_variable.status
 *   FROM conversion_custom_variable
 *
 * Kept as a map rather than inlined at the call site so the names stay the
 * currency everywhere else - the queue rows, the health check and the CRM all
 * speak in names, and only the wire format speaks in ids. Re-run the query
 * above if a variable is ever recreated in the Google Ads UI, because deleting
 * and re-adding one changes its id while leaving the name identical.
 *
 * A name missing from this map is skipped and logged, never fatal: a conversion
 * without its segmentation is worth far more than no conversion at all.
 *
 * This file is duplicated verbatim in
 * apps/frontend/config/conversion-custom-variables.js.
 */

export const CONVERSION_CUSTOM_VARIABLE_IDS = Object.freeze({
  // verified ENABLED on customer 8653181901, 9 Sep 2026
  client_type: "27493833",
  lead_source: "27366760",
  city: "27493836",
});

/** Numeric id for a variable name, or "" when it is not configured. */
export function resolveCustomVariableId(name) {
  const key = String(name == null ? "" : name).trim().toLowerCase();
  if (!key) {
    return "";
  }
  // Already an id - passed through so a caller that resolved it earlier is not
  // punished for having done the right thing.
  if (/^\d+$/.test(key)) {
    return key;
  }
  return CONVERSION_CUSTOM_VARIABLE_IDS[key] || "";
}
