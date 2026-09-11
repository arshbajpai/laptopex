import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryCostEntry from "@/models/InventoryCostEntry";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryItem from "@/models/InventoryItem";
import InventoryLaptopModel from "@/models/InventoryLaptopModel";
import InventoryLocation from "@/models/InventoryLocation";
import InventoryPart from "@/models/InventoryPart";
import InventoryPartStock from "@/models/InventoryPartStock";
import InventoryProcurement from "@/models/InventoryProcurement";
import InventoryQcPoint from "@/models/InventoryQcPoint";
import InventoryVendor from "@/models/InventoryVendor";
import InventoryWarrantyPlan from "@/models/InventoryWarrantyPlan";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  handleInventoryDatabaseError,
  normalizeExpenseTypeDoc,
  normalizeLaptopModelDoc,
  normalizeLocationDoc,
  normalizePartDoc,
  normalizeQcPointDoc,
  normalizeText,
  normalizeVendorDoc,
  normalizeWarrantyPlanDoc,
  toFiniteNumber,
} from "@/utils/inventoryServer";
import {
  INVENTORY_DEFAULT_LOCATIONS,
  INVENTORY_DEFAULT_WARRANTY_PLANS,
  INVENTORY_LOCATION_TYPES,
  INVENTORY_PART_TYPES,
  INVENTORY_SLOT_FIELDS,
} from "@/utils/inventoryConstants";
import { INVENTORY_DEFAULT_QC_POINTS } from "@/utils/inventoryQcDefaults";

const ENTITY_MAP = {
  vendors: {
    model: InventoryVendor,
    normalize: normalizeVendorDoc,
    label: "Vendor",
    requiredField: "name",
    apply(payload) {
      return {
        name: normalizeText(payload?.name),
        code: normalizeText(payload?.code),
        city: normalizeText(payload?.city),
        contactPerson: normalizeText(payload?.contactPerson),
        phone: normalizeText(payload?.phone),
        email: normalizeText(payload?.email).toLowerCase(),
        address: normalizeText(payload?.address),
        notes: normalizeText(payload?.notes),
        isActive: payload?.isActive !== false,
      };
    },
    async countUsage(id) {
      const [items, stock] = await Promise.all([
        InventoryItem.countDocuments({ vendorId: id }),
        InventoryPartStock.countDocuments({ vendorId: id }),
      ]);
      return items + stock;
    },
  },
  laptopModels: {
    model: InventoryLaptopModel,
    normalize: normalizeLaptopModelDoc,
    label: "Laptop model",
    requiredField: "label",
    apply(payload) {
      return {
        label: normalizeText(payload?.label),
        brand: normalizeText(payload?.brand),
        webUrl: normalizeText(payload?.webUrl),
        notes: normalizeText(payload?.notes),
        isActive: payload?.isActive !== false,
      };
    },
    countUsage(id) {
      return InventoryItem.countDocuments({ laptopModelId: id });
    },
  },
  parts: {
    model: InventoryPart,
    normalize: normalizePartDoc,
    label: "Component",
    requiredField: "name",
    apply(payload) {
      const type = normalizeText(payload?.type);
      return {
        type: INVENTORY_PART_TYPES.includes(type) ? type : "other",
        name: normalizeText(payload?.name),
        label: normalizeText(payload?.label) || normalizeText(payload?.name),
        notes: normalizeText(payload?.notes),
        isStockTracked: payload?.isStockTracked !== false,
        isActive: payload?.isActive !== false,
      };
    },
    async countUsage(id) {
      const slotFilter = { $or: INVENTORY_SLOT_FIELDS.map((slot) => ({ [`${slot.key}.partId`]: id })) };
      const [stock, fitted] = await Promise.all([
        InventoryPartStock.countDocuments({ partId: id }),
        InventoryItem.countDocuments(slotFilter),
      ]);
      return stock + fitted;
    },
  },
  expenseTypes: {
    model: InventoryExpenseType,
    normalize: normalizeExpenseTypeDoc,
    label: "Expense type",
    requiredField: "title",
    apply(payload) {
      return {
        title: normalizeText(payload?.title),
        description: normalizeText(payload?.description),
        isActive: payload?.isActive !== false,
      };
    },
    countUsage(id) {
      return InventoryCostEntry.countDocuments({ expenseTypeId: id });
    },
  },
  locations: {
    model: InventoryLocation,
    normalize: normalizeLocationDoc,
    label: "Location",
    requiredField: "name",
    defaults: INVENTORY_DEFAULT_LOCATIONS.map((location, index) => ({
      ...location,
      address: "",
      notes: "",
      sortOrder: index,
      isActive: true,
    })),
    apply(payload) {
      const type = normalizeText(payload?.type);
      return {
        name: normalizeText(payload?.name),
        type: INVENTORY_LOCATION_TYPES.includes(type) ? type : "store",
        city: normalizeText(payload?.city),
        address: normalizeText(payload?.address),
        notes: normalizeText(payload?.notes),
        sortOrder: Math.max(0, Math.trunc(toFiniteNumber(payload?.sortOrder, 0))),
        isActive: payload?.isActive !== false,
      };
    },
    countUsage(id) {
      return InventoryItem.countDocuments({ locationId: id });
    },
  },
  warrantyPlans: {
    model: InventoryWarrantyPlan,
    normalize: normalizeWarrantyPlanDoc,
    label: "Warranty plan",
    requiredField: "title",
    defaults: INVENTORY_DEFAULT_WARRANTY_PLANS.map((plan, index) => ({
      ...plan,
      sortOrder: index,
      isActive: true,
    })),
    apply(payload) {
      return {
        title: normalizeText(payload?.title),
        description: normalizeText(payload?.description),
        months: Math.max(0, Math.trunc(toFiniteNumber(payload?.months, 0))),
        sortOrder: Math.max(0, Math.trunc(toFiniteNumber(payload?.sortOrder, 0))),
        isActive: payload?.isActive !== false,
      };
    },
    countUsage(id) {
      return InventoryProcurement.countDocuments({ "lines.warrantyPlanId": id });
    },
  },
  qcPoints: {
    model: InventoryQcPoint,
    normalize: normalizeQcPointDoc,
    label: "Quality checkpoint",
    requiredField: "title",
    defaults: INVENTORY_DEFAULT_QC_POINTS.map((point, index) => ({
      section: point.section,
      title: point.title,
      description: point.description || "",
      isMandatory: Boolean(point.isMandatory),
      expectsValue: Boolean(point.expectsValue),
      valueLabel: point.expectsValue ? point.valueLabel || "Value" : "",
      sortOrder: index,
      isActive: true,
    })),
    apply(payload) {
      const expectsValue = Boolean(payload?.expectsValue);
      return {
        section: normalizeText(payload?.section) || "General",
        title: normalizeText(payload?.title),
        description: normalizeText(payload?.description),
        isMandatory: Boolean(payload?.isMandatory),
        expectsValue,
        valueLabel: expectsValue ? normalizeText(payload?.valueLabel) || "Value" : "",
        sortOrder: Math.max(0, Math.trunc(toFiniteNumber(payload?.sortOrder, 0))),
        isActive: payload?.isActive !== false,
      };
    },
    countUsage(id) {
      return InventoryItem.countDocuments({ "qcResults.qcPointId": id });
    },
  },
};

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

async function loadAllMasters() {
  const [vendors, laptopModels, parts, expenseTypes, qcPoints, locations, warrantyPlans] = await Promise.all([
    InventoryVendor.find({}).sort({ name: 1 }).lean(),
    InventoryLaptopModel.find({}).sort({ label: 1 }).lean(),
    InventoryPart.find({}).sort({ type: 1, name: 1 }).lean(),
    InventoryExpenseType.find({}).sort({ title: 1 }).lean(),
    InventoryQcPoint.find({}).sort({ section: 1, sortOrder: 1, title: 1 }).lean(),
    InventoryLocation.find({}).sort({ sortOrder: 1, name: 1 }).lean(),
    InventoryWarrantyPlan.find({}).sort({ sortOrder: 1, title: 1 }).lean(),
  ]);

  return {
    vendors: vendors.map(normalizeVendorDoc),
    laptopModels: laptopModels.map(normalizeLaptopModelDoc),
    parts: parts.map(normalizePartDoc),
    expenseTypes: expenseTypes.map(normalizeExpenseTypeDoc),
    qcPoints: qcPoints.map(normalizeQcPointDoc),
    locations: locations.map(normalizeLocationDoc),
    warrantyPlans: warrantyPlans.map(normalizeWarrantyPlanDoc),
  };
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    await connectToDatabase();
    return NextResponse.json({ success: true, ...(await loadAllMasters()) });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load inventory masters.");
  }
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const entityKey = normalizeText(body?.entity);
    const entity = ENTITY_MAP[entityKey];

    if (!entity) {
      return NextResponse.json({ success: false, message: "Invalid master entity." }, { status: 400 });
    }

    await connectToDatabase();

    // One-time helper: fills an empty list with a sensible starting set, so nobody has
    // to type 26 checkpoints or five locations before recording their first machine.
    if (body?.action === "loadDefaults") {
      if (!entity.defaults) {
        return NextResponse.json(
          { success: false, message: `${entity.label} has no default set to load.` },
          { status: 400 },
        );
      }

      const existingCount = await entity.model.countDocuments({});
      if (existingCount > 0) {
        return NextResponse.json(
          {
            success: false,
            message: `${entity.label} list already has entries. Add or edit them individually.`,
          },
          { status: 400 },
        );
      }

      await entity.model.insertMany(entity.defaults);

      return NextResponse.json({
        success: true,
        message: `${entity.defaults.length} default ${entity.label.toLowerCase()} entries added.`,
        ...(await loadAllMasters()),
      });
    }

    const payload = entity.apply(body?.payload || {});
    if (!payload[entity.requiredField]) {
      return NextResponse.json(
        { success: false, message: `${entity.label} name is required.` },
        { status: 400 },
      );
    }

    const docId = normalizeText(body?.id);

    let doc;
    if (docId) {
      doc = await entity.model
        .findByIdAndUpdate(docId, { $set: payload }, { new: true, runValidators: true })
        .lean();
    } else {
      doc = await entity.model.create(payload);
      doc = doc.toObject();
    }

    if (!doc) {
      return NextResponse.json({ success: false, message: "Master record not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: `${entity.label} saved successfully.`,
      item: entity.normalize(doc),
      ...(await loadAllMasters()),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to save inventory master.");
  }
}

/**
 * Masters are only removable while nothing references them; anything already used is
 * deactivated instead, so historical units keep showing the right vendor or component.
 */
export async function DELETE(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const url = new URL(request.url);
    const entityKey = normalizeText(url.searchParams.get("entity"));
    const id = normalizeText(url.searchParams.get("id"));
    const entity = ENTITY_MAP[entityKey];

    if (!entity || !id) {
      return NextResponse.json({ success: false, message: "Invalid delete request." }, { status: 400 });
    }

    await connectToDatabase();
    const usage = await entity.countUsage(id);
    if (usage > 0) {
      return NextResponse.json(
        {
          success: false,
          message: `${entity.label} is used by ${usage} record(s). Mark it inactive instead of deleting.`,
        },
        { status: 400 },
      );
    }

    const deleted = await entity.model.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ success: false, message: "Master record not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: `${entity.label} deleted successfully.`,
      ...(await loadAllMasters()),
    });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to delete inventory master.");
  }
}
