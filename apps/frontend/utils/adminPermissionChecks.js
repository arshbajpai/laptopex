function normalizeText(value) {
  return String(value || "").trim();
}

export function canUserViewPermission(userPermissions, permissionKey) {
  const normalized = normalizeText(permissionKey);
  if (!normalized) {
    return true;
  }

  const tokens = Array.isArray(userPermissions) ? userPermissions : [];
  return tokens.includes(`${normalized}:view`) || tokens.includes(`${normalized}:edit`);
}

