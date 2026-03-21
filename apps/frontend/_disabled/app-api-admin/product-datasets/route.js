import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import ProductDataSet from "@/models/ProductDataSet";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildProductDataSetPayload } from "@/utils/productDataSetPayload";

function parseBooleanParam(value) {
  if (value === null) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (normalized === "true") {
    return true;
  }
  if (normalized === "false") {
    return false;
  }

  return null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function validateProductsExist(productItems) {
  if (!Array.isArray(productItems) || productItems.length === 0) {
    return { success: true };
  }

  const productIds = productItems.map((item) => item.productId);
  const existingCount = await Product.countDocuments({
    _id: { $in: productIds },
    isDeleted: false,
  });

  if (existingCount !== productIds.length) {
    return {
      success: false,
      error: NextResponse.json(
        { success: false, message: "One or more selected products are missing or deleted." },
        { status: 400 },
      ),
    };
  }

  return { success: true };
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const body = await request.json();
    const payloadResult = buildProductDataSetPayload(body);

    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const validation = await validateProductsExist(payloadResult.value.products);
    if (!validation.success) {
      return validation.error;
    }

    const created = await ProductDataSet.create(payloadResult.value);
    const dataSet = await ProductDataSet.findById(created._id).lean();

    return NextResponse.json(
      {
        success: true,
        message: "Product data set created successfully.",
        dataSet: {
          ...dataSet,
          productsCount: Array.isArray(dataSet?.products) ? dataSet.products.length : 0,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Data set slug conflict. Please retry." },
        { status: 409 },
      );
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to create product data set." },
      { status: 500 },
    );
  }
}

export async function GET(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const includeDeleted = parseBooleanParam(searchParams.get("includeDeleted"));
    if (includeDeleted === null) {
      return NextResponse.json(
        { success: false, message: "includeDeleted must be true or false." },
        { status: 400 },
      );
    }

    const filter = {};
    if (!includeDeleted) {
      filter.isDeleted = false;
    }

    const search = searchParams.get("search")?.trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: regex }, { slug: regex }];
    }

    await connectToDatabase();

    const dataSets = await ProductDataSet.find(filter)
      .sort({ createdAt: -1 })
      .select("name slug isActive isDeleted products createdAt updatedAt")
      .lean();

    return NextResponse.json({
      success: true,
      dataSets: dataSets.map((item) => ({
        ...item,
        productsCount: Array.isArray(item.products) ? item.products.length : 0,
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/product-datasets failed", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch product data sets." },
      { status: 500 },
    );
  }
}
