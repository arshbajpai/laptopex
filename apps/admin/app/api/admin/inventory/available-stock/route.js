import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  INVENTORY_ITEM_POPULATE,
  handleInventoryDatabaseError,
  normalizeText,
} from "@/utils/inventoryServer";
import { INVENTORY_SELLABLE_STATUSES, INVENTORY_STATUS_LABELS } from "@/utils/inventoryConstants";

/**
 * What the sales team can quote from, grouped the way they think about stock:
 * one row per model + RAM + storage combination, with how many are on the shelf.
 *
 * Sold units are excluded. Nothing here is reserved - two people can quote the same
 * machine, which is deliberate at this stage: a procurement is a proposal, not a
 * commitment.
 */
/**
 * Placeholder parts left over from the first version of the module ("NO RAM",
 * "Slot Not Available") still sit in some slots until the migration is run. They are
 * not real components, so they must never appear in a customer-facing configuration.
 */
function isPlaceholderLabel(label) {
  const normalized = label.trim().toLowerCase();
  return normalized === "slot not available" || normalized === "slot not avalible" || normalized.startsWith("no ");
}

function slotLabels(slots) {
  return slots
    .filter((slot) => slot?.partId && slot?.available !== false)
    .map(
      (slot) =>
        normalizeText(slot?.partId?.label) ||
        normalizeText(slot?.partId?.name) ||
        normalizeText(slot?.label),
    )
    .filter((label) => label && !isPlaceholderLabel(label));
}

function describeConfig(item) {
  const ramParts = slotLabels([item.ramSlot1, item.ramSlot2]);
  const storageParts = slotLabels([item.storageSlot1, item.storageSlot2]);

  return {
    ram: ramParts.join(" + ") || "No RAM",
    storage: storageParts.join(" + ") || "No Storage",
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const url = new URL(request.url);
    const search = normalizeText(url.searchParams.get("search"));
    const status = normalizeText(url.searchParams.get("status"));
    const laptopModelId = normalizeText(url.searchParams.get("laptopModelId"));
    const locationId = normalizeText(url.searchParams.get("locationId"));

    await connectToDatabase();

    const query = {
      status: status && INVENTORY_SELLABLE_STATUSES.includes(status)
        ? status
        : { $in: INVENTORY_SELLABLE_STATUSES },
    };
    if (laptopModelId) {
      query.laptopModelId = laptopModelId;
    }
    if (locationId) {
      query.locationId = locationId;
    }

    const rows = await InventoryItem.find(query)
      .sort({ createdAt: -1 })
      .limit(2000)
      .populate(INVENTORY_ITEM_POPULATE)
      .lean();

    const grouped = new Map();
    rows.forEach((item) => {
      const modelName = normalizeText(item?.laptopModelId?.label) || "Unknown model";
      const { ram, storage } = describeConfig(item);
      const key = `${normalizeText(item?.laptopModelId?._id)}|${ram}|${storage}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          key,
          laptopModelId: normalizeText(item?.laptopModelId?._id),
          modelName,
          brand: normalizeText(item?.laptopModelId?.brand),
          ram,
          storage,
          available: 0,
          statusBreakdown: {},
          locations: {},
          serials: [],
        });
      }

      const group = grouped.get(key);
      group.available += 1;
      const itemStatus = normalizeText(item?.status);
      group.statusBreakdown[itemStatus] = (group.statusBreakdown[itemStatus] || 0) + 1;

      const locationName = normalizeText(item?.locationId?.name) || "No location";
      group.locations[locationName] = (group.locations[locationName] || 0) + 1;

      if (group.serials.length < 25) {
        group.serials.push(normalizeText(item?.serialNumber));
      }
    });

    let groups = Array.from(grouped.values());

    if (search) {
      const term = search.toLowerCase();
      groups = groups.filter(
        (group) =>
          group.modelName.toLowerCase().includes(term) ||
          group.ram.toLowerCase().includes(term) ||
          group.storage.toLowerCase().includes(term) ||
          group.serials.some((serial) => serial.toLowerCase().includes(term)),
      );
    }

    groups.sort((a, b) => b.available - a.available || a.modelName.localeCompare(b.modelName));

    return NextResponse.json({
      success: true,
      groups: groups.map((group) => ({
        ...group,
        statusSummary: Object.entries(group.statusBreakdown)
          .map(([key, count]) => `${INVENTORY_STATUS_LABELS[key] || key}: ${count}`)
          .join(", "),
        locationSummary: Object.entries(group.locations)
          .map(([key, count]) => `${key}: ${count}`)
          .join(", "),
      })),
    });
  } catch (error) {
    const { status, body } = handleInventoryDatabaseError(error, "Failed to load available stock.");
    return NextResponse.json(body, { status });
  }
}
