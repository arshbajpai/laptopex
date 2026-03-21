export function getRequestIp(request) {
  const forwardedFor = request?.headers?.get?.("x-forwarded-for");
  if (forwardedFor) {
    const first = String(forwardedFor).split(",")[0];
    if (first && first.trim()) {
      return first.trim();
    }
  }

  const realIp = request?.headers?.get?.("x-real-ip");
  if (realIp && String(realIp).trim()) {
    return String(realIp).trim();
  }

  return "unknown";
}

