function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isLikelyIp(value) {
  const candidate = normalizeText(value).replace(/^\[|\]$/g, "");
  if (!candidate) {
    return false;
  }

  const ipv4 =
    /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(candidate);
  if (ipv4) {
    return true;
  }

  return /^[a-fA-F0-9:]+$/.test(candidate) && candidate.includes(":");
}

function firstForwardedIp(value) {
  const forwarded = normalizeText(value);
  if (!forwarded) {
    return "";
  }
  const first = forwarded.split(",")[0];
  return normalizeText(first);
}

export function getRequestIp(request) {
  const candidates = [
    normalizeText(request?.headers?.get?.("cf-connecting-ip")),
    firstForwardedIp(request?.headers?.get?.("x-forwarded-for")),
    normalizeText(request?.headers?.get?.("x-real-ip")),
    normalizeText(request?.headers?.get?.("true-client-ip")),
    normalizeText(request?.headers?.get?.("x-client-ip")),
  ];

  for (const candidate of candidates) {
    if (isLikelyIp(candidate)) {
      return candidate.replace(/^\[|\]$/g, "");
    }
  }

  return "unknown";
}
