import mongoose from "mongoose";
import { ORDER_STATUS, PAYMENT_STATUS } from "../config/model-constants";

const orderProductSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    title: { type: String, trim: true, required: true },
    variation: { type: mongoose.Schema.Types.Mixed, default: {} },
    quantity: { type: Number, min: 1, required: true },
    price: { type: Number, min: 0, required: true },
  },
  {
    _id: false,
    strict: true,
  },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      unique: true,
      index: true,
      required: true,
      trim: true,
    },
    products: { type: [orderProductSchema], default: [], required: true },
    subtotal: { type: Number, min: 0, required: true },
    tax: { type: Number, min: 0, required: true },
    totalAmount: { type: Number, min: 0, required: true },
    payableNow: { type: Number, min: 0, default: 0 },
    codConfirmationFee: { type: Number, min: 0, default: 0 },
    paymentMethod: { type: String, trim: true, default: "" },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUS,
      default: "pending",
      index: true,
    },
    phonePeMerchantTransactionId: { type: String, trim: true, default: "" },
    phonePeTransactionId: { type: String, trim: true, default: "" },
    orderStatus: {
      type: String,
      enum: ORDER_STATUS,
      default: "processing",
      index: true,
    },
    rfid: { type: String, trim: true, default: "", index: true },
    trackingId: { type: String, trim: true, default: "" },
    courierName: { type: String, trim: true, default: "" },
    internalNotes: { type: String, trim: true, default: "" },
    customerDetails: {
      name: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, lowercase: true, default: "" },
      phone: { type: String, trim: true, default: "" },
      address: { type: String, trim: true, default: "" },
      city: { type: String, trim: true, default: "" },
      pincode: { type: String, trim: true, default: "" },
    },
    accountCreatedOnCheckout: { type: Boolean, default: false },
    customerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ "customerDetails.email": 1 });
orderSchema.index({ createdAt: -1 });

export default mongoose.models.Order || mongoose.model("Order", orderSchema);
