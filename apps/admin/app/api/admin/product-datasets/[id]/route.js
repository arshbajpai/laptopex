import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import ProductDataSet from "@/models/ProductDataSet";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildProductDataSetPayload, isValidObjectId } from "@/utils/productDataSetPayload";

function getDataSetId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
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

async function buildDataSetDetail(dataSet) {
  const productEntries = Array.isArray(dataSet?.products) ? dataSet.products : [];
  const productIds = productEntries.map((item) => item.productId);

  if (productIds.length === 0) {
    return {
      ...dataSet,
      products: [],
      productsCount: 0,
    };
  }

  const products = await Product.find({ _id: { $in: productIds } })
    .select("title slug basePrice stockStatus isActive isDeleted images")
    .lean();

  const productById = new Map(products.map((product) => [String(product._id), product]));

  const hydratedProducts = productEntries
    .map((entry) => {
      const product = productById.get(String(entry.productId));
      if (!product) {
        return null;
      }

      return {
        ...entry,
        product,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.priority - b.priority);

  return {
    ...dataSet,
    products: hydratedProducts,
    productsCount: hydratedProducts.length,
  };
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getDataSetId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid data set id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const dataSet = await ProductDataSet.findById(id).lean();
    if (!dataSet) {
      return NextResponse.json(
        { success: false, message: "Product data set not found." },
        { status: 404 },
      );
    }

    const detail = await buildDataSetDetail(dataSet);
    return NextResponse.json({ success: true, dataSet: detail });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch product data set." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getDataSetId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid data set id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildProductDataSetPayload(body, { partial: true });
    if (payloadResult.error) {
      return NextResponse.json(
        { success: false, message: payloadResult.error },
        { status: 400 },
      );
    }

    if (Object.keys(payloadResult.value).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields provided for update." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const dataSet = await ProductDataSet.findById(id);
    if (!dataSet) {
      return NextResponse.json(
        { success: false, message: "Product data set not found." },
        { status: 404 },
      );
    }

    const validation = await validateProductsExist(payloadResult.value.products);
    if (!validation.success) {
      return validation.error;
    }

    Object.assign(dataSet, payloadResult.value);
    await dataSet.save();

    const detail = await buildDataSetDetail(dataSet.toObject());

    return NextResponse.json({
      success: true,
      message: "Product data set updated successfully.",
      dataSet: detail,
    });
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
      { success: false, message: "Failed to update product data set." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getDataSetId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid data set id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const permanent = request.nextUrl.searchParams.get("permanent") === "true";

    const dataSet = await ProductDataSet.findById(id);
    if (!dataSet) {
      return NextResponse.json(
        { success: false, message: "Product data set not found." },
        { status: 404 },
      );
    }

    if (permanent) {
      await ProductDataSet.deleteOne({ _id: id });
      return NextResponse.json({
        success: true,
        message: "Product data set permanently deleted.",
      });
    }

    if (dataSet.isDeleted) {
      return NextResponse.json({
        success: true,
        message: "Product data set is already deleted.",
      });
    }

    dataSet.isDeleted = true;
    await dataSet.save();

    return NextResponse.json({
      success: true,
      message: "Product data set deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete product data set." },
      { status: 500 },
    );
  }
}
