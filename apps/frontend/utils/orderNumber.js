import Order from "@/models/Order";

export async function generateOrderNumber() {
  const year = new Date().getFullYear();
  const orderNumberPattern = `^LTX-${year}-\\d+$`;

  const [latestOrder] = await Order.aggregate([
    {
      $match: {
        orderNumber: { $regex: orderNumberPattern },
      },
    },
    {
      $project: {
        sequence: {
          $toInt: {
            $arrayElemAt: [{ $split: ["$orderNumber", "-"] }, 2],
          },
        },
      },
    },
    { $sort: { sequence: -1 } },
    { $limit: 1 },
  ]);

  const nextSequence = (Number(latestOrder?.sequence) || 0) + 1;
  const sequence = String(nextSequence).padStart(4, "0");
  return `LTX-${year}-${sequence}`;
}

export default generateOrderNumber;
