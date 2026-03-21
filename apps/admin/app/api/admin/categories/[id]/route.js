import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";
import Product from "@/models/Product";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { buildCategoryPayload, isValidObjectId } from "@/utils/categoryPayload";
import { getCategoryStaticPaths } from "@/utils/publicStaticPaths";
import { revalidateAndWarmStaticPaths } from "@/utils/staticRevalidation";

function getCategoryId(params) {
  return typeof params?.id === "string" ? params.id.trim() : "";
}

async function hasActiveProductsLinked(categoryId) {
  return Product.exists({
    isDeleted: false,
    $or: [{ categoryId }, { categoryIds: categoryId }],
  });
}

async function hasChildCategories(categoryId) {
  return Category.exists({ parentId: categoryId });
}

async function hasCircularParent(categoryId, parentId) {
  const targetId = categoryId.toString();
  let currentParentId = parentId ? parentId.toString() : null;
  const visited = new Set();

  while (currentParentId) {
    if (currentParentId === targetId || visited.has(currentParentId)) {
      return true;
    }

    visited.add(currentParentId);

    const parent = await Category.findById(currentParentId).select("parentId").lean();
    if (!parent || !parent.parentId) {
      return false;
    }

    currentParentId = parent.parentId.toString();
  }

  return false;
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const id = getCategoryId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid category id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const category = await Category.findById(id).lean();
    if (!category) {
      return NextResponse.json(
        { success: false, message: "Category not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, category });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to fetch category." },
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
    const id = getCategoryId(params);
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid category id." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const payloadResult = buildCategoryPayload(body, { partial: true });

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

    const category = await Category.findById(id);
    if (!category) {
      return NextResponse.json(
        { success: false, message: "Category not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = getCategoryStaticPaths(category.toObject());
    if (payloadResult.value.parentId !== undefined) {
      if (payloadResult.value.parentId === id) {
        return NextResponse.json(
          { success: false, message: "Category cannot be parent of itself." },
          { status: 400 },
        );
      }

      if (payloadResult.value.parentId !== null) {
        const parent = await Category.findOne({
          _id: payloadResult.value.parentId,
          isDeleted: false,
        })
          .select("_id")
          .lean();

        if (!parent) {
          return NextResponse.json(
            { success: false, message: "Parent category not found." },
            { status: 404 },
          );
        }

        const circular = await hasCircularParent(id, payloadResult.value.parentId);
        if (circular) {
          return NextResponse.json(
            { success: false, message: "Circular parent relationship is not allowed." },
            { status: 400 },
          );
        }
      }
    }

    Object.assign(category, payloadResult.value);
    await category.save();
    await revalidateAndWarmStaticPaths(request, {
      paths: [...previousStaticPaths, ...getCategoryStaticPaths(category.toObject())],
      warm: false,
    });

    return NextResponse.json({
      success: true,
      message: "Category updated successfully.",
      category: category.toObject(),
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
        { success: false, message: "Slug conflict. Please retry." },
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
      { success: false, message: "Failed to update category." },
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
    const id = getCategoryId(params);
    const permanent = request.nextUrl.searchParams.get("permanent") === "true";
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid category id." },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const category = await Category.findById(id);
    if (!category) {
      return NextResponse.json(
        { success: false, message: "Category not found." },
        { status: 404 },
      );
    }

    const previousStaticPaths = getCategoryStaticPaths(category.toObject());
    if (permanent) {
      const [activeProducts, childCategories] = await Promise.all([
        hasActiveProductsLinked(id),
        hasChildCategories(id),
      ]);

      if (activeProducts) {
        return NextResponse.json(
          {
            success: false,
            message: "Cannot permanently delete category with active products.",
          },
          { status: 409 },
        );
      }

      if (childCategories) {
        return NextResponse.json(
          {
            success: false,
            message: "Cannot permanently delete category with child categories.",
          },
          { status: 409 },
        );
      }

      await Category.deleteOne({ _id: id });
      await revalidateAndWarmStaticPaths(request, {
        paths: previousStaticPaths,
        warm: false,
      });

      return NextResponse.json({
        success: true,
        message: "Category permanently deleted successfully.",
      });
    }

    if (category.isDeleted) {
      await revalidateAndWarmStaticPaths(request, {
        paths: previousStaticPaths,
        warm: false,
      });
      return NextResponse.json({
        success: true,
        message: "Category is already deleted.",
      });
    }

    const activeProducts = await hasActiveProductsLinked(id);

    if (activeProducts) {
      return NextResponse.json(
        {
          success: false,
          message: "Cannot delete category with active products.",
        },
        { status: 409 },
      );
    }

    category.isDeleted = true;
    await category.save();
    await revalidateAndWarmStaticPaths(request, {
      paths: previousStaticPaths,
      warm: false,
    });

    return NextResponse.json({
      success: true,
      message: "Category soft-deleted successfully.",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to delete category." },
      { status: 500 },
    );
  }
}
