import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryExpenseType from "@/models/InventoryExpenseType";
import InventoryLaptopModel from "@/models/InventoryLaptopModel";
import InventoryPart from "@/models/InventoryPart";
import InventoryVendor from "@/models/InventoryVendor";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  normalizeExpenseTypeDoc,
  normalizeLaptopModelDoc,
  normalizePartDoc,
  normalizeText,
  normalizeVendorDoc,
} from "@/utils/inventoryServer";

const ENTITY_MAP = {
  vendors: {
    model: InventoryVendor,
    normalize: normalizeVendorDoc,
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
  },
  laptopModels: {
    model: InventoryLaptopModel,
    normalize: normalizeLaptopModelDoc,
    apply(payload) {
      return {
        label: normalizeText(payload?.label),
        brand: normalizeText(payload?.brand),
        webUrl: normalizeText(payload?.webUrl),
        notes: normalizeText(payload?.notes),
        isActive: payload?.isActive !== false,
      };
    },
  },
  parts: {
    model: InventoryPart,
    normalize: normalizePartDoc,
    apply(payload) {
      return {
        type: normalizeText(payload?.type),
        name: normalizeText(payload?.name),
        label: normalizeText(payload?.label),
        notes: normalizeText(payload?.notes),
        isSlotPlaceholder: Boolean(payload?.isSlotPlaceholder),
        isStockTracked: payload?.isStockTracked !== false,
        isActive: payload?.isActive !== false,
      };
    },
  },
  expenseTypes: {
    model: InventoryExpenseType,
    normalize: normalizeExpenseTypeDoc,
    apply(payload) {
      return {
        title: normalizeText(payload?.title),
        description: normalizeText(payload?.description),
        isActive: payload?.isActive !== false,
      };
    },
  },
};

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

async function loadAllMasters() {
  const [vendors, laptopModels, parts, expenseTypes] = await Promise.all([
    InventoryVendor.find({}).sort({ name: 1 }).lean(),
    InventoryLaptopModel.find({}).sort({ label: 1 }).lean(),
    InventoryPart.find({}).sort({ type: 1, name: 1 }).lean(),
    InventoryExpenseType.find({}).sort({ title: 1 }).lean(),
  ]);

  return {
    vendors: vendors.map(normalizeVendorDoc),
    laptopModels: laptopModels.map(normalizeLaptopModelDoc),
    parts: parts.map(normalizePartDoc),
    expenseTypes: expenseTypes.map(normalizeExpenseTypeDoc),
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
    return handleDatabaseError(error, "Failed to load inventory masters.");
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
      return NextResponse.json(
        { success: false, message: "Invalid master entity." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const payload = entity.apply(body?.payload || {});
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
      return NextResponse.json(
        { success: false, message: "Master record not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Inventory master saved successfully.",
      item: entity.normalize(doc),
      ...(await loadAllMasters()),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }
    return handleDatabaseError(error, "Failed to save inventory master.");
  }
}
