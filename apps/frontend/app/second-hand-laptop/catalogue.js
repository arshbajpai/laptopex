import connectToDatabase from "@/lib/mongodb";
import Product from "@/models/Product";
import Review from "@/models/Review";
import { listing } from "./inventory.mjs";

export async function catalogue() {
  try {
    await connectToDatabase();
    const records = await Product.find({
      isActive: true,
      isDeleted: false,
      stockStatus: "in_stock",
      stock: { $gt: 0 },
    })
      .select(
        "title slug images brand stockStatus stock isActive isDeleted productType featured bestSeller attributes productAttributes specificationAttributes warranty variations basePrice comparePrice",
      )
      .sort({ createdAt: -1, _id: 1 })
      .lean();
    const entries = records.map(listing).filter(Boolean);
    const ratings = await Review.aggregate([
      { $match: { status: "approved", productId: { $in: records.map((p) => p._id) } } },
      { $group: { _id: "$productId", average: { $avg: "$averageRating" }, count: { $sum: 1 } } },
    ]).catch(() => []);
    const byId = new Map(ratings.map((r) => [String(r._id), r]));
    return entries.map((p) => {
      const review = byId.get(p.id);
      return review?.average ? { ...p, rating: review.average.toFixed(1), reviewCount: review.count } : p;
    });
  } catch (error) {
    console.error("[second-hand-laptop] Inventory unavailable", error.name);
    return [];
  }
}
