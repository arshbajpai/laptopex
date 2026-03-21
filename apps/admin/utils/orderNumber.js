import Order from "@/models/Order";

export async function generateOrderNumber() {
  const year = new Date().getFullYear();
  const yearStart = new Date(year, 0, 1);
  const nextYearStart = new Date(year + 1, 0, 1);

  const count = await Order.countDocuments({
    createdAt: {
      $gte: yearStart,
      $lt: nextYearStart,
    },
  });

  const sequence = String(count + 1).padStart(4, "0");
  return `LTX-${year}-${sequence}`;
}

export default generateOrderNumber;
