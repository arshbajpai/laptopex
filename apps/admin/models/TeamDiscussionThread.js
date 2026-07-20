import mongoose from "mongoose";

const threadParticipantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    roleSnapshot: { type: String, trim: true, default: "" },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false, strict: true },
);

const typingStateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, trim: true, default: "" },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false, strict: true },
);

const teamDiscussionThreadSchema = new mongoose.Schema(
  {
    threadType: {
      type: String,
      enum: ["direct", "group"],
      default: "direct",
      index: true,
    },
    threadKey: { type: String, trim: true, default: "", index: true },
    title: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    participants: { type: [threadParticipantSchema], default: [] },
    groupAdminIds: { type: [mongoose.Schema.Types.ObjectId], ref: "User", default: [] },
    groupImageUrl: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    isArchived: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    lastMessageAt: { type: Date, default: null, index: true },
    lastMessageText: { type: String, trim: true, default: "" },
    lastMessageType: { type: String, trim: true, default: "text" },
    lastMessageSenderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    typingStates: { type: [typingStateSchema], default: [] },
    pinnedBy: { type: [mongoose.Schema.Types.ObjectId], ref: "User", default: [] },
  },
  {
    strict: true,
    timestamps: true,
  },
);

teamDiscussionThreadSchema.index({ threadType: 1, threadKey: 1 }, { unique: true, sparse: true });
teamDiscussionThreadSchema.index({ "participants.userId": 1, lastMessageAt: -1 });
teamDiscussionThreadSchema.index({ isActive: 1, isArchived: 1, updatedAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.TeamDiscussionThread) {
  delete mongoose.models.TeamDiscussionThread;
}

const TeamDiscussionThreadModel =
  mongoose.models.TeamDiscussionThread ||
  mongoose.model("TeamDiscussionThread", teamDiscussionThreadSchema);

export default TeamDiscussionThreadModel;
