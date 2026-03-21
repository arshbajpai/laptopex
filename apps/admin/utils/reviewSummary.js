import mongoose from "mongoose";
import Review from "@/models/Review";

export const EMPTY_REVIEW_SUMMARY = {
  averageRating: 0,
  totalReviews: 0,
  categoryAverages: {
    productQuality: 0,
    service: 0,
    delivery: 0,
    support: 0,
  },
  breakdown: {
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0,
  },
};

function toObjectId(value) {
  if (!value) {
    return null;
  }

  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }

  if (!mongoose.Types.ObjectId.isValid(String(value))) {
    return null;
  }

  return new mongoose.Types.ObjectId(String(value));
}

function roundToOne(value) {
  return Number((Number(value) || 0).toFixed(1));
}

export async function getReviewSummaryForProduct(productId) {
  const objectId = toObjectId(productId);
  if (!objectId) {
    return { ...EMPTY_REVIEW_SUMMARY };
  }

  const [aggregateRows, breakdownRows] = await Promise.all([
    Review.aggregate([
      {
        $match: {
          productId: objectId,
          status: "approved",
        },
      },
      {
        $group: {
          _id: null,
          totalReviews: { $sum: 1 },
          averageRating: { $avg: "$averageRating" },
          avgProductQuality: { $avg: "$ratingProductQuality" },
          avgService: { $avg: "$ratingService" },
          avgDelivery: { $avg: "$ratingDelivery" },
          avgSupport: { $avg: "$ratingSupport" },
        },
      },
    ]),
    Review.aggregate([
      {
        $match: {
          productId: objectId,
          status: "approved",
        },
      },
      {
        $addFields: {
          rounded: {
            $max: [
              1,
              {
                $min: [5, { $round: ["$averageRating", 0] }],
              },
            ],
          },
        },
      },
      {
        $group: {
          _id: "$rounded",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  if (!aggregateRows.length) {
    return { ...EMPTY_REVIEW_SUMMARY };
  }

  const row = aggregateRows[0];
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

  for (const item of breakdownRows) {
    const star = Number(item?._id);
    if (star >= 1 && star <= 5) {
      breakdown[star] = Number(item?.count) || 0;
    }
  }

  return {
    averageRating: roundToOne(row.averageRating),
    totalReviews: Number(row.totalReviews) || 0,
    categoryAverages: {
      productQuality: roundToOne(row.avgProductQuality),
      service: roundToOne(row.avgService),
      delivery: roundToOne(row.avgDelivery),
      support: roundToOne(row.avgSupport),
    },
    breakdown,
  };
}

