import jwt from "jsonwebtoken";

const JWT_EXPIRY = "7d";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return secret;
}

export function generateToken(payload, options = {}) {
  const expiresIn =
    typeof options?.expiresIn === "string" && options.expiresIn.trim()
      ? options.expiresIn.trim()
      : JWT_EXPIRY;

  return jwt.sign(payload, getJwtSecret(), { expiresIn });
}

export function verifyToken(token) {
  if (!token) {
    return null;
  }

  try {
    return jwt.verify(token, getJwtSecret());
  } catch {
    return null;
  }
}
