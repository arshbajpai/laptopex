import mongoose from "mongoose";
import CustomerRfidLink from "@/models/CustomerRfidLink";
import Order from "@/models/Order";

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function normalizeRfid(value) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return "";
  }
  if (!/^LAPX-[A-Z0-9]{6,32}$/.test(text)) {
    return "";
  }
  return text;
}

function toObjectId(value) {
  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }

  const text = normalizeText(value);
  if (!text || !mongoose.Types.ObjectId.isValid(text)) {
    return null;
  }
  return new mongoose.Types.ObjectId(text);
}

function getRfidFromRequest(request) {
  if (!request) {
    return "";
  }

  const fromCookie = normalizeText(request?.cookies?.get?.("rfid")?.value);
  if (fromCookie) {
    return fromCookie;
  }

  const fromHeader = normalizeText(request?.headers?.get?.("x-rfid"));
  if (fromHeader) {
    return fromHeader;
  }

  return "";
}

async function backfillOrderOwnership({ customerUserId, customerEmail }) {
  if (!customerUserId || !customerEmail) {
    return;
  }

  await Order.updateMany(
    {
      customerUserId: null,
      "customerDetails.email": customerEmail,
    },
    {
      $set: { customerUserId },
    },
  );
}

export async function mapRfidToCustomerFromRequest({
  request,
  user,
  source = "login",
} = {}) {
  const customerUserId = toObjectId(user?._id);
  const customerEmail = normalizeEmail(user?.email);
  const customerName = normalizeText(user?.name);
  const normalizedSource = normalizeText(source).toLowerCase() || "login";

  if (!customerUserId || !customerEmail) {
    return { mapped: false, reason: "user_missing" };
  }

  const now = new Date();
  const rfid = normalizeRfid(getRfidFromRequest(request));

  if (rfid) {
    await CustomerRfidLink.findOneAndUpdate(
      { rfid },
      {
        $set: {
          customerUserId,
          customerEmail,
          customerName,
          mapSource: normalizedSource,
          lastSeenAt: now,
          lastLoginAt: now,
        },
        $setOnInsert: {
          firstMappedAt: now,
          loginCount: 0,
        },
        $inc: { loginCount: 1 },
      },
      { upsert: true },
    );
  }

  await backfillOrderOwnership({ customerUserId, customerEmail });
  return { mapped: Boolean(rfid), rfid };
}

export function normalizeIndianMobileDigits(value) {
  const digits = normalizeText(value).replace(/\D/g, "");
  if (!digits) {
    return "";
  }

  if (digits.length === 10) {
    return digits;
  }

  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }

  return "";
}

export function formatIndianMobileWithCode(value) {
  const digits = normalizeIndianMobileDigits(value);
  if (!digits) {
    return "";
  }
  return `+91${digits}`;
}
