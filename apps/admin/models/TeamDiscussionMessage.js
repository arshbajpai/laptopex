import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, default: "" },
    url: { type: String, trim: true, default: "" },
    fileName: { type: String, trim: true, default: "" },
    contentType: { type: String, trim: true, default: "" },
    sizeBytes: { type: Number, min: 0, default: 0 },
  },
  { _id: false, strict: true },
);

const seenStateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seenAt: { type: Date, default: Date.now },
  },
  { _id: false, strict: true },
);

const replySnapshotSchema = new mongoose.Schema(
  {
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: "TeamDiscussionMessage", default: null },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    senderName: { type: String, trim: true, default: "" },
    body: { type: String, trim: true, default: "" },
    attachmentName: { type: String, trim: true, default: "" },
    attachmentType: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const teamDiscussionMessageSchema = new mongoose.Schema(
  {
    threadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeamDiscussionThread",
      required: true,
      index: true,
    },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    senderName: { type: String, trim: true, default: "" },
    messageType: {
      type: String,
      enum: ["text", "file", "mixed", "system"],
      default: "text",
      index: true,
    },
    body: { type: String, trim: true, default: "" },
    attachments: { type: [attachmentSchema], default: [] },
    seenBy: { type: [seenStateSchema], default: [] },
    isImportant: { type: Boolean, default: false, index: true },
    importantBy: { type: [mongoose.Schema.Types.ObjectId], ref: "User", default: [] },
    isPinned: { type: Boolean, default: false, index: true },
    pinnedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    pinnedAt: { type: Date, default: null },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedForUserIds: { type: [mongoose.Schema.Types.ObjectId], ref: "User", default: [] },
    replyTo: { type: replySnapshotSchema, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    strict: true,
    timestamps: true,
  },
);

teamDiscussionMessageSchema.index({ threadId: 1, createdAt: -1 });
teamDiscussionMessageSchema.index({ threadId: 1, isPinned: 1, pinnedAt: -1, createdAt: -1 });
teamDiscussionMessageSchema.index({ threadId: 1, deletedForUserIds: 1, createdAt: -1 });
teamDiscussionMessageSchema.index({ senderId: 1, createdAt: -1 });
teamDiscussionMessageSchema.index({ body: "text" });

if (process.env.NODE_ENV !== "production" && mongoose.models.TeamDiscussionMessage) {
  delete mongoose.models.TeamDiscussionMessage;
}

const TeamDiscussionMessageModel =
  mongoose.models.TeamDiscussionMessage ||
  mongoose.model("TeamDiscussionMessage", teamDiscussionMessageSchema);

export default TeamDiscussionMessageModel;
