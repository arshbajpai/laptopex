import { notFound, redirect } from "next/navigation";
import connectToDatabase from "@/lib/mongodb";
import Category from "@/models/Category";

export const dynamic = "force-dynamic";

const CATEGORY_ALIAS_MAP = {
  dell: "dell-second-hand-laptop",
  hp: "hp-second-hand-laptop",
  lenovo: "lenovo-second-hand-laptop",
};

function normalizeSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

async function resolveCategorySlug(inputSlug) {
  const normalized = normalizeSlug(inputSlug);
  if (!normalized) {
    return "";
  }

  const directSlug = CATEGORY_ALIAS_MAP[normalized] || normalized;

  await connectToDatabase();

  const directMatch = await Category.findOne({
    slug: directSlug,
    isDeleted: false,
    isActive: true,
  })
    .select("slug")
    .lean();
  if (directMatch?.slug) {
    return directMatch.slug;
  }

  const fuzzyRegex = new RegExp(normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const fuzzyMatch = await Category.findOne({
    isDeleted: false,
    isActive: true,
    $or: [{ slug: fuzzyRegex }, { name: fuzzyRegex }],
  })
    .select("slug")
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  return fuzzyMatch?.slug || "";
}

export default async function LegacyProductCategoryPage({ params }) {
  const slug = normalizeSlug(params?.slug);
  if (!slug) {
    notFound();
  }

  const categorySlug = await resolveCategorySlug(slug);
  if (!categorySlug) {
    notFound();
  }

  redirect(`/${categorySlug}`);
}
