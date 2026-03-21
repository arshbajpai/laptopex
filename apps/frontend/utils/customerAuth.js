import { serialize } from "cookie";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { generateToken, verifyToken } from "@/utils/auth";
import { isBuyerRole, normalizeRoleId } from "@/config/user-access";

const CUSTOMER_AUTH_COOKIE = "customer_token";
const ONE_DAY_IN_SECONDS = 60 * 60 * 24;
const THIRTY_DAYS_IN_SECONDS = ONE_DAY_IN_SECONDS * 30;

function normalizeUserName(value) {
  return String(value || "").trim();
}

function normalizeUserEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function normalizeUserPhone(value) {
  return String(value || "").trim();
}

export function toPublicCustomer(userDoc) {
  if (!userDoc) {
    return null;
  }

  return {
    id: userDoc._id?.toString?.() || "",
    name: normalizeUserName(userDoc.name),
    email: normalizeUserEmail(userDoc.email),
    phone: normalizeUserPhone(userDoc.phone || userDoc.mobileNumber),
    profilePicture: String(userDoc.profilePicture || "").trim(),
    loginType: String(userDoc.loginType || "password"),
    emailVerified: Boolean(userDoc.emailVerifiedAt),
    lastLoginAt: userDoc.lastLoginAt ? new Date(userDoc.lastLoginAt).toISOString() : "",
  };
}

function getCustomerTokenFromRequest(request) {
  return request?.cookies?.get?.(CUSTOMER_AUTH_COOKIE)?.value || "";
}

export function createCustomerToken(user, { rememberMe = false } = {}) {
  const expiresIn = rememberMe ? "30d" : "1d";
  const role = isBuyerRole(user?.role) ? normalizeRoleId(user.role) : "buyer";

  return generateToken(
    {
      id: user._id?.toString?.() || "",
      role,
      email: normalizeUserEmail(user.email),
      type: "customer",
    },
    { expiresIn },
  );
}

export function appendCustomerAuthCookie(response, token, { rememberMe = false } = {}) {
  if (!response || !token) {
    return;
  }

  response.headers.append(
    "Set-Cookie",
    serialize(CUSTOMER_AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: rememberMe ? THIRTY_DAYS_IN_SECONDS : ONE_DAY_IN_SECONDS,
      path: "/",
    }),
  );
}

export function clearCustomerAuthCookie(response) {
  if (!response) {
    return;
  }

  response.headers.append(
    "Set-Cookie",
    serialize(CUSTOMER_AUTH_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      expires: new Date(0),
      maxAge: 0,
      path: "/",
    }),
  );
}

export async function getCustomerFromRequest(request) {
  const token = getCustomerTokenFromRequest(request);
  const decoded = verifyToken(token);

  if (!decoded || !isBuyerRole(decoded.role) || !decoded.id) {
    return null;
  }

  await connectToDatabase();
  const user = await User.findById(decoded.id)
    .select(
      "_id name email phone mobileNumber profilePicture loginType emailVerifiedAt lastLoginAt role status isActive",
    )
    .lean();

  if (!user || !isBuyerRole(user.role) || user.status === "inactive" || user.isActive === false) {
    return null;
  }

  return user;
}
