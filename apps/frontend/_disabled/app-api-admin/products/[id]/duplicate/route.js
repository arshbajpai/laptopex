import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { isValidObjectId } from "@/utils/productPayload";

function getProductId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

function buildDuplicatedTitle(title) {
  const safeTitle = String(title || "").trim() || "Untitled Product";
  return safeTitle.endsWith(" Copy") ? `${safeTitle} 2` : `${safeTitle} Copy`;
}

export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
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

    const existingProduct = await Product.findById(id).lean();
    if (!existingProduct) {
      return NextResponse.json(
        { success: false, message: "Product not found." },
        { status: 404 },
      );
    }

    const duplicatePayload = {
      ...existingProduct,
      title: buildDuplicatedTitle(existingProduct.title),
      isActive: false,
      isDeleted: false,
      source: {
        platform: "manual",
        wpType: "",
      },
    };

    delete duplicatePayload._id;
    delete duplicatePayload.slug;
    delete duplicatePayload.createdAt;
    delete duplicatePayload.updatedAt;
    delete duplicatePayload.__v;

    const duplicated = await Product.create(duplicatePayload);
    const product = await Product.findById(duplicated._id).lean();

    return NextResponse.json(
      {
        success: true,
        message: "Product duplicated successfully.",
        product,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "Duplicate key conflict while duplicating product." },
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
      { success: false, message: "Failed to duplicate product." },
      { status: 500 },
    );
  }
}
