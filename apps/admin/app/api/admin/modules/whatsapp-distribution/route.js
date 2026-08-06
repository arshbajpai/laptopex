import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import WhatsAppDistributionConfig from "@/models/WhatsAppDistributionConfig";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  WHATSAPP_DISTRIBUTION_ASSIGNABLE_ROLE_IDS,
  canConfigureWhatsAppDistribution,
  normalizeRoleId,
} from "@/config/user-access";
import {
  WHATSAPP_DISTRIBUTION_METHOD,
  buildWeightedQueue,
  getTodayWhatsAppAnalytics,
  normalizePhone,
  normalizeWeight,
  resolveFallbackWhatsAppPhone,
} from "@/utils/whatsappDistribution";
import {
  DEFAULT_LEAD_REGION_KEY,
  LEAD_REGION_OPTIONS,
  getLeadRegionLabel,
  normalizeLeadRegionKey,
} from "@/utils/leadRegion";

function normalizeText(value) {
  return String(value || "").trim();
}

function toAssignableUserPayload(userDoc) {
  const phone = normalizePhone(
    userDoc?.whatsappNumber || userDoc?.mobileNumber || userDoc?.phone,
  );
  return {
    userId: userDoc?._id?.toString?.() || "",
    name: normalizeText(userDoc?.name),
    role: normalizeRoleId(userDoc?.role),
    roleName: normalizeText(userDoc?.roleName),
    phone,
  };
}

function toConfigPayload(configDoc, fallbackPhone) {
  const participants = Array.isArray(configDoc?.participants)
    ? configDoc.participants.map((participant) => ({
        userId: participant?.userId ? String(participant.userId) : "",
        name: normalizeText(participant?.name),
        phone: normalizePhone(participant?.phone),
        weight: normalizeWeight(participant?.weight),
      }))
    : [];

  const totalWeight = participants.reduce((sum, participant) => sum + participant.weight, 0);
  const regionInputs = Array.isArray(configDoc?.regions) ? configDoc.regions : [];
  const regionByKey = new Map(
    regionInputs.map((region) => [normalizeLeadRegionKey(region?.key), region]),
  );
  const regions = LEAD_REGION_OPTIONS.map((option) => {
    const region = regionByKey.get(option.key) || {};
    const regionParticipants = Array.isArray(region?.participants)
      ? region.participants.map((participant) => ({
          userId: participant?.userId ? String(participant.userId) : "",
          name: normalizeText(participant?.name),
          phone: normalizePhone(participant?.phone),
          weight: normalizeWeight(participant?.weight),
        }))
      : [];
    const finalParticipants =
      option.key === DEFAULT_LEAD_REGION_KEY && regionParticipants.length === 0
        ? participants
        : regionParticipants;
    const regionWeight = finalParticipants.reduce(
      (sum, participant) => sum + participant.weight,
      0,
    );

    return {
      key: option.key,
      label: normalizeText(region?.label) || option.label,
      participants: finalParticipants,
      totalWeight: regionWeight,
      pointer: Number(region?.pointer) || 0,
      queueSize: Array.isArray(region?.queue) ? region.queue.length : 0,
    };
  });

  return {
    method: WHATSAPP_DISTRIBUTION_METHOD,
    enabled: configDoc?.enabled !== false,
    defaultPhone: normalizePhone(configDoc?.defaultPhone) || fallbackPhone,
    pointer: Number(configDoc?.pointer) || 0,
    queueSize: Array.isArray(configDoc?.queue) ? configDoc.queue.length : 0,
    participants,
    totalWeight,
    regions,
    updatedAt: configDoc?.updatedAt ? new Date(configDoc.updatedAt).toISOString() : "",
  };
}

function handleDatabaseError(error, fallbackMessage) {
  const isMongoSelectionError =
    error?.name === "MongooseServerSelectionError" ||
    /Could not connect to any servers/i.test(String(error?.message || ""));

  if (isMongoSelectionError) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Database connection failed. Please whitelist your current IP in MongoDB Atlas Network Access and try again.",
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ success: false, message: fallbackMessage }, { status: 500 });
}

async function fetchAssignableUsers() {
  const users = await User.find({
    role: { $in: WHATSAPP_DISTRIBUTION_ASSIGNABLE_ROLE_IDS },
    isActive: { $ne: false },
    $or: [{ status: "active" }, { status: { $exists: false } }, { status: null }],
  })
    .sort({ name: 1 })
    .select("_id name role roleName whatsappNumber mobileNumber phone status isActive")
    .lean();

  return users.map(toAssignableUserPayload).filter((user) => Boolean(user.userId));
}

function getRegionInputs(body) {
  const rawRegions = Array.isArray(body?.regions) ? body.regions : [];
  if (rawRegions.length > 0) {
    return rawRegions;
  }

  const legacyParticipants = Array.isArray(body?.participants) ? body.participants : [];
  return LEAD_REGION_OPTIONS.map((region) => ({
    key: region.key,
    participants: region.key === DEFAULT_LEAD_REGION_KEY ? legacyParticipants : [],
  }));
}

function ensureConfigPermission(auth) {
  if (auth.error) {
    return auth.error;
  }

  if (!canConfigureWhatsAppDistribution(auth?.admin?.role)) {
    return NextResponse.json(
      { success: false, message: "You do not have permission to configure this module." },
      { status: 403 },
    );
  }

  return null;
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureConfigPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    await connectToDatabase();

    const [configDoc, assignableUsers, analytics] = await Promise.all([
      WhatsAppDistributionConfig.findOne({}).sort({ updatedAt: -1 }).lean(),
      fetchAssignableUsers(),
      getTodayWhatsAppAnalytics(),
    ]);

    const fallbackPhone = await resolveFallbackWhatsAppPhone(configDoc);

    return NextResponse.json(
      {
        success: true,
        config: toConfigPayload(configDoc, fallbackPhone),
        assignableUsers,
        analytics: {
          today: analytics,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return handleDatabaseError(error, "Failed to load WhatsApp distribution settings.");
  }
}

export async function PUT(request) {
  const auth = await authorizeAdminRequest(request);
  const permissionError = ensureConfigPermission(auth);
  if (permissionError) {
    return permissionError;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const method = normalizeText(body?.method) || WHATSAPP_DISTRIBUTION_METHOD;
    const enabled = body?.enabled !== false;
    const defaultPhone = normalizePhone(body?.defaultPhone);
    const regionInputs = getRegionInputs(body);

    if (method !== WHATSAPP_DISTRIBUTION_METHOD) {
      return NextResponse.json(
        { success: false, message: "Only Weighted Round Robin is supported." },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const assignableUsers = await fetchAssignableUsers();
    const assignableById = new Map(assignableUsers.map((user) => [user.userId, user]));

    const regions = [];

    for (const option of LEAD_REGION_OPTIONS) {
      const input =
        regionInputs.find((region) => normalizeLeadRegionKey(region?.key) === option.key) || {};
      const participantInputs = Array.isArray(input?.participants) ? input.participants : [];
      const participants = [];
      let weightSum = 0;

      for (const item of participantInputs) {
        const userId = normalizeText(item?.userId);
        const weight = normalizeWeight(item?.weight);
        if (!userId) {
          continue;
        }

        const user = assignableById.get(userId);
        if (!user) {
          return NextResponse.json(
            { success: false, message: "One or more selected users are invalid." },
            { status: 400 },
          );
        }

        if (!user.phone) {
          return NextResponse.json(
            {
              success: false,
              message: `Please update WhatsApp/Mobile number for ${user.name} before adding to distribution.`,
            },
            { status: 400 },
          );
        }

        if (weight <= 0) {
          continue;
        }

        participants.push({
          userId,
          name: user.name,
          phone: user.phone,
          weight,
        });
        weightSum += weight;
      }

      if (participants.length > 0 && weightSum !== 100) {
        return NextResponse.json(
          {
            success: false,
            message: `${getLeadRegionLabel(option.key)} total weight must equal 100%.`,
          },
          { status: 400 },
        );
      }

      const queue = buildWeightedQueue(participants);
      if (participants.length > 0 && queue.length !== 100) {
        return NextResponse.json(
          {
            success: false,
            message: `Invalid ${getLeadRegionLabel(option.key)} queue. Please ensure weights total 100%.`,
          },
          { status: 400 },
        );
      }

      regions.push({
        key: option.key,
        label: option.label,
        participants,
        queue,
        pointer: 0,
      });
    }

    const defaultRegion =
      regions.find((region) => region.key === DEFAULT_LEAD_REGION_KEY) || regions[0] || {};
    const participants = Array.isArray(defaultRegion.participants)
      ? defaultRegion.participants
      : [];
    const queue = buildWeightedQueue(participants);

    const fallbackPhone =
      defaultPhone ||
      (await resolveFallbackWhatsAppPhone({
        defaultPhone: "",
      }));

    const updatedDoc = await WhatsAppDistributionConfig.findOneAndUpdate(
      {},
      {
        $set: {
          method: WHATSAPP_DISTRIBUTION_METHOD,
          enabled,
          defaultPhone: fallbackPhone,
          participants: participants.map((participant) => ({
            userId: participant.userId,
            name: participant.name,
            phone: participant.phone,
            weight: participant.weight,
          })),
          queue,
          pointer: 0,
          regions,
          updatedByUserId: auth.admin.id || null,
        },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    const analytics = await getTodayWhatsAppAnalytics();

    return NextResponse.json(
      {
        success: true,
        message: "WhatsApp distribution settings saved successfully.",
        config: toConfigPayload(updatedDoc, fallbackPhone),
        assignableUsers,
        analytics: { today: analytics },
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    return handleDatabaseError(error, "Failed to save WhatsApp distribution settings.");
  }
}
