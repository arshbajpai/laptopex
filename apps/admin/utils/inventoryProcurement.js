import { INVENTORY_SALES_GST_PERCENT } from "@/utils/inventoryConstants";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function money(value) {
  return Math.max(0, Number(toNumber(value, 0).toFixed(2)));
}

/**
 * Works out one line: quantity times unit price, less that line's own discount.
 * Discount is per line only - there is no order-level discount on a procurement.
 */
export function calculateLine(line) {
  const quantity = Math.max(1, Math.trunc(toNumber(line?.quantity, 1)));
  const unitPrice = money(line?.unitPrice);
  const gross = money(quantity * unitPrice);

  const discountValue = Math.max(0, toNumber(line?.discountValue, 0));
  const rawDiscount =
    line?.discountType === "percent" ? (gross * Math.min(100, discountValue)) / 100 : discountValue;
  // A discount can never exceed the line it sits on.
  const lineDiscount = money(Math.min(gross, rawDiscount));

  return {
    quantity,
    unitPrice,
    gross,
    lineDiscount,
    lineTotal: money(gross - lineDiscount),
  };
}

/**
 * Rolls the lines up into the figures shown on the procurement. GST is added on top of
 * the discounted value, so the customer sees exactly what they pay.
 */
export function calculateProcurementTotals(lines, withGst) {
  const rows = Array.isArray(lines) ? lines : [];

  const totals = rows.reduce(
    (accumulator, line) => {
      const computed = calculateLine(line);
      return {
        subTotal: accumulator.subTotal + computed.gross,
        totalDiscount: accumulator.totalDiscount + computed.lineDiscount,
        taxableAmount: accumulator.taxableAmount + computed.lineTotal,
        totalQuantity: accumulator.totalQuantity + computed.quantity,
      };
    },
    { subTotal: 0, totalDiscount: 0, taxableAmount: 0, totalQuantity: 0 },
  );

  const gstPercent = withGst ? INVENTORY_SALES_GST_PERCENT : 0;
  const taxableAmount = money(totals.taxableAmount);
  const gstAmount = money((taxableAmount * gstPercent) / 100);

  return {
    subTotal: money(totals.subTotal),
    totalDiscount: money(totals.totalDiscount),
    taxableAmount,
    gstPercent,
    gstAmount,
    grandTotal: money(taxableAmount + gstAmount),
    totalQuantity: Math.max(0, Math.trunc(totals.totalQuantity)),
  };
}

function inr(value) {
  return `INR ${Number(toNumber(value, 0)).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Builds the message the sales team pastes straight into WhatsApp. Kept close to the
 * format the team already used, with `*bold*` markers WhatsApp renders natively.
 */
export function buildWhatsAppMessage(procurement) {
  const customer = procurement?.customer || {};
  const lines = Array.isArray(procurement?.lines) ? procurement.lines : [];
  const totals = calculateProcurementTotals(lines, procurement?.withGst);
  const isCorporate = customer.type === "corporate";
  const parts = [];

  parts.push("*Procurement Details*");
  if (procurement?.procurementNumber) {
    parts.push(`*Procurement No:* ${procurement.procurementNumber}`);
  }

  if (isCorporate && customer.companyName) {
    parts.push(`*Company Name:* ${customer.companyName}`);
    parts.push(`*Contact Person:* ${customer.name}`);
  } else {
    parts.push(`*Customer Name:* ${customer.name || "-"}`);
  }

  if (customer.mobile) {
    parts.push(`*Mobile:* ${customer.mobile}`);
  }
  if (customer.email) {
    parts.push(`*Email:* ${customer.email}`);
  }
  if (customer.deliveryAddress) {
    parts.push(`*Delivery Address:* ${customer.deliveryAddress}`);
  }
  if (customer.billingAddress && customer.billingAddress !== customer.deliveryAddress) {
    parts.push(`*Billing Address:* ${customer.billingAddress}`);
  }
  if (procurement?.withGst && customer.gstNumber) {
    parts.push(`*GST Number:* ${customer.gstNumber}`);
  }

  parts.push("");
  parts.push("🛒 *Order Details:*");

  lines.forEach((line, index) => {
    const computed = calculateLine(line);
    const accessories = [
      line.includesCharger ? "Charger" : "",
      line.includesBag ? "Bag" : "",
      line.includesMouse ? "Mouse" : "",
    ].filter(Boolean);

    parts.push("");
    parts.push(`*${index + 1}. ${line.modelName || "Laptop"}*`);

    const config = [line.ram ? `RAM: ${line.ram}` : "", line.storage ? `Storage: ${line.storage}` : ""]
      .filter(Boolean)
      .join(" | ");
    if (config) {
      parts.push(config);
    }

    parts.push(`*Quantity:* ${computed.quantity}`);
    parts.push(`*Unit Price:* ${inr(computed.unitPrice)}`);
    if (computed.lineDiscount > 0) {
      const label =
        line.discountType === "percent" ? `${toNumber(line.discountValue, 0)}%` : inr(line.discountValue);
      parts.push(`*Discount:* ${label} (-${inr(computed.lineDiscount)})`);
    }
    parts.push(`*Line Total:* ${inr(computed.lineTotal)}`);

    if (accessories.length > 0) {
      parts.push(`*Included:* ${accessories.join(", ")}`);
    }
    if (line.warrantyTitle) {
      parts.push(`*Warranty:* ${line.warrantyTitle}`);
      if (line.warrantyDescription) {
        parts.push(line.warrantyDescription);
      }
    }
    if (line.notes) {
      parts.push(`*Note:* ${line.notes}`);
    }
    parts.push("-----------------------");
  });

  parts.push("");
  parts.push(`*Sub Total:* ${inr(totals.subTotal)}`);
  if (totals.totalDiscount > 0) {
    parts.push(`*Total Discount:* -${inr(totals.totalDiscount)}`);
    parts.push(`*Amount After Discount:* ${inr(totals.taxableAmount)}`);
  }
  if (procurement?.withGst) {
    parts.push(`*GST (${totals.gstPercent}%):* ${inr(totals.gstAmount)}`);
  }
  parts.push(`💰 *Final Payable:* ${inr(totals.grandTotal)}${procurement?.withGst ? " (incl. GST)" : ""}`);

  if (procurement?.notes) {
    parts.push("");
    parts.push(`*Note:* ${procurement.notes}`);
  }

  return parts.join("\n");
}
