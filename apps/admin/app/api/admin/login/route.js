import bcrypt from "bcryptjs";
import { serialize } from "cookie";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { isAdminRole, toRoleMetadata } from "@/config/user-access";
import { generateToken } from "@/utils/auth";
import { consumeRateLimit } from "@/utils/rateLimit";
import { getRequestIp } from "@/utils/requestIp";
import {
  isTrackingIpExcluded,
  normalizeIpAddress,
  upsertExcludedTrackingIp,
} from "@/utils/trackingIpExclusions";
import { findAdminRoleByKey, flattenPermissionTokens } from "@/utils/adminRoles";
import { normalizeRoleId } from "@/config/user-access";

const ADMIN_SESSION_TIMEOUT_SECONDS = 60 * 60 * 8;
const AUTO_EXCLUDE_NOTE = "Auto excluded on admin login";
const ADMIN_COOKIE_DOMAIN = String(process.env.ADMIN_COOKIE_DOMAIN || "").trim() || undefined;
const ADMIN_ROUTE_BY_PERMISSION = [
  { key: "dashboard.overview", href: "/" },
  { key: "crm.dashboard", href: "/crm/dashboard" },
  { key: "crm.all_leads", href: "/crm/all-leads" },
  { key: "catalogue.products", href: "/products" },
  { key: "catalogue.categories", href: "/categories" },
  { key: "inventory.dashboard", href: "/inventory" },
  { key: "commerce.orders", href: "/orders" },
  { key: "commerce.reviews", href: "/reviews" },
  { key: "seo.settings", href: "/seo" },
  { key: "module.captcha_settings", href: "/modules/captcha" },
  { key: "blog.blogs", href: "/blogs" },
  { key: "support.tickets", href: "/modules/support" },
  { key: "admin.profile", href: "/profile" },
];

function normalizePermissionTokens(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => String(item || "").trim())
    .filter(Boolean);
}

function permissionsEqual(left, right) {
  const leftSorted = [...new Set(normalizePermissionTokens(left))].sort();
  const rightSorted = [...new Set(normalizePermissionTokens(right))].sort();
  if (leftSorted.length !== rightSorted.length) {
    return false;
  }
  for (let index = 0; index < leftSorted.length; index += 1) {
    if (leftSorted[index] !== rightSorted[index]) {
      return false;
    }
  }
  return true;
}

function resolveLoginRedirectPath({ isSuperAdmin = false, permissions = [] } = {}) {
  if (isSuperAdmin) {
    return "/";
  }

  const tokens = new Set(normalizePermissionTokens(permissions));
  for (const item of ADMIN_ROUTE_BY_PERMISSION) {
    if (tokens.has(`${item.key}:edit`) || tokens.has(`${item.key}:view`)) {
      return item.href;
    }
  }

  return "/";
}

function resolveAdminCookieDomain(request) {
  const host = String(request?.headers?.get?.("host") || "")
    .split(":")[0]
    .trim()
    .toLowerCase();

  if (!ADMIN_COOKIE_DOMAIN || !host || host === "localhost" || host === "127.0.0.1") {
    return undefined;
  }

  const normalizedDomain = ADMIN_COOKIE_DOMAIN.replace(/^\./, "").toLowerCase();
  if (host === normalizedDomain || host.endsWith(`.${normalizedDomain}`)) {
    return ADMIN_COOKIE_DOMAIN;
  }

  return undefined;
}

async function ensureAdminIpExclusion({ ipAddress, user, roleMeta }) {
  const normalizedIp = normalizeIpAddress(ipAddress);
  if (!normalizedIp) {
    return;
  }

  const alreadyExcluded = await isTrackingIpExcluded(normalizedIp);
  if (alreadyExcluded) {
    return;
  }

  await upsertExcludedTrackingIp({
    ipAddress: normalizedIp,
    note: AUTO_EXCLUDE_NOTE,
    admin: {
      id: user?._id?.toString?.() || "",
      name: user?.name || "",
      email: user?.email || "",
      role: roleMeta?.roleName || user?.role || "",
    },
  });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = String(body?.email || "")
      .toLowerCase()
      .trim();
    const password = String(body?.password || "");
    const ip = getRequestIp(request);

    const limiter = consumeRateLimit({
      key: `admin:login:${ip}:${email || "unknown"}`,
      limit: 8,
      windowMs: 60_000,
    });

    if (!limiter.allowed) {
      return NextResponse.json(
        { success: false, message: "Too many login attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(limiter.retryAfterSeconds) } },
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: "Email and password are required." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const user = await User.findOne({ email });
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 },
      );
    }

    if (!isAdminRole(user.role) || user.status === "inactive" || user.isActive === false) {
      return NextResponse.json(
        { success: false, message: "Access forbidden." },
        { status: 403 },
      );
    }

    const passwordMatched = await bcrypt.compare(password, user.password);
    if (!passwordMatched) {
      return NextResponse.json(
        { success: false, message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const storedPermissions = normalizePermissionTokens(user.permissions);
    const roleLookupKeys = [
      normalizeRoleId(user.accessRoleId),
      normalizeRoleId(user.role),
      normalizeRoleId(user.roleId),
    ].filter(Boolean);
    let resolvedRole = null;
    for (const roleKey of roleLookupKeys) {
      // eslint-disable-next-line no-await-in-loop
      const matched = await findAdminRoleByKey(roleKey);
      if (matched) {
        resolvedRole = matched;
        break;
      }
    }

    const resolvedBaseRole = normalizeRoleId(resolvedRole?.baseRole) || normalizeRoleId(user.role);
    const resolvedPermissions = resolvedRole
      ? flattenPermissionTokens(resolvedRole.permissions)
      : storedPermissions;
    const resolvedAccessRoleId = normalizeRoleId(resolvedRole?.key || user.accessRoleId || "");
    const resolvedAccessRoleName = String(resolvedRole?.name || user.accessRoleName || "").trim();
    const roleMeta = toRoleMetadata(resolvedBaseRole);
    const token = generateToken(
      {
        id: user._id.toString(),
        role: resolvedBaseRole || user.role,
        roleId: roleMeta.roleId,
        roleName: roleMeta.roleName,
        status: user.status || "active",
      },
      { expiresIn: "8h" },
    );

    const updatePayload = {
      lastLoginAt: new Date(),
    };
    if (resolvedRole) {
      updatePayload.role = resolvedBaseRole || user.role;
      updatePayload.roleId = roleMeta.roleId;
      updatePayload.roleName = roleMeta.roleName;
      updatePayload.accessRoleId = resolvedAccessRoleId;
      updatePayload.accessRoleName = resolvedAccessRoleName;
      if (!permissionsEqual(user.permissions, resolvedPermissions)) {
        updatePayload.permissions = resolvedPermissions;
      }
    }

    // Session creation must not depend on this audit/role-sync write. For
    // example, Atlas can temporarily reject writes when a storage quota is
    // reached even though credential reads still work. Failing the entire
    // login here would prevent an otherwise valid admin from signing in.
    try {
      await User.updateOne({ _id: user._id }, { $set: updatePayload });
    } catch (error) {
      console.error("[admin-login] Failed to update login metadata:", error);
    }

    try {
      await ensureAdminIpExclusion({
        ipAddress: ip,
        user,
        roleMeta,
      });
    } catch (error) {
      console.error("[admin-login] Failed to auto exclude admin IP:", error);
    }

    const response = NextResponse.json({
      success: true,
      message: "Login successful.",
      redirectTo: resolveLoginRedirectPath({
        isSuperAdmin: roleMeta.role === "super_admin",
        permissions: resolvedPermissions,
      }),
    });

    response.headers.append(
      "Set-Cookie",
      serialize("admin_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: ADMIN_SESSION_TIMEOUT_SECONDS,
        path: "/",
        ...(resolveAdminCookieDomain(request)
          ? { domain: resolveAdminCookieDomain(request) }
          : {}),
      }),
    );

    return response;
  } catch (error) {
    console.error("Admin login failed:", error);
    return NextResponse.json(
      { success: false, message: "Login failed." },
      { status: 500 },
    );
  }
}
