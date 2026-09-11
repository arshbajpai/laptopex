import mongoose from "mongoose";

const noteMentionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

/**
 * A message left on a laptop unit by whoever is working on it - typically an operation
 * team member flagging something to an admin ("RAM kharab hai"). Anyone with inventory
 * access can post one and @mention the people who need to see it.
 */
const inventoryNoteSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryItem", required: true, index: true },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    author: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
      email: { type: String, trim: true, lowercase: true, default: "" },
    },
    mentions: { type: [noteMentionSchema], default: [] },
    isResolved: { type: Boolean, default: false, index: true },
    resolvedAt: { type: Date, default: null },
    resolvedBy: {
      id: { type: String, trim: true, default: "" },
      name: { type: String, trim: true, default: "" },
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

inventoryNoteSchema.index({ itemId: 1, createdAt: -1 });
inventoryNoteSchema.index({ "mentions.userId": 1, isResolved: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.InventoryNote) {
  delete mongoose.models.InventoryNote;
}

const InventoryNoteModel =
  mongoose.models.InventoryNote || mongoose.model("InventoryNote", inventoryNoteSchema);

export default InventoryNoteModel;
