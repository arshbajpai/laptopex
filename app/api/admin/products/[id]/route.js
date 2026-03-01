import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildProductPayload, isValidObjectId } from "@/utils/productPayload";

function getProductId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

export async function GET(request, { params }) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const product = await Product.findById(id).lean();
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, product });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch product." },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildProductPayload(body, { partial: true });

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

    const product = await Product.findById(id);
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    if (payloadResult.value.categoryId) {
      const categoryExists = await Category.exists({ _id: payloadResult.value.categoryId });
      if (!categoryExists) {
        return NextResponse.json(
          { success: false, message: "Category not found." },
          { status: 404 },
        );
      }
    }

    Object.assign(product, payloadResult.value);
    await product.save();

    return NextResponse.json({
      success: true,
      message: "Product updated successfully.",
      product: product.toObject(),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { success: false, message: "Invalid JSON payload." },
        { status: 400 },
      );
    }

    if (error?.code === 11000) {
      const duplicateField = Object.keys(error?.keyPattern || {})[0];
      const message =
        duplicateField === "slug"
          ? "Product slug already exists."
          : "Duplicate key conflict. Please retry.";

      return NextResponse.json({ success: false, message }, { status: 409 });
    }

    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { success: false, message: "Failed to update product." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  const auth = authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getProductId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid product id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const product = await Product.findById(id);
    if (!product) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    if (!product.isDeleted) {
      product.isDeleted = true;
      await product.save();
    }

    return NextResponse.json({
      success: true,
      message: "Product soft-deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete product." },
      { status: 500 },
    );
  }
}
