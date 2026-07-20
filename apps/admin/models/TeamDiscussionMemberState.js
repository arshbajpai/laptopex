import mongoose from "mongoose";

const teamDiscussionMemberStateSchema = new mongoose.Schema(
  {
    threadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeamDiscussionThread",
      required: true,
      index: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    unreadCount: { type: Number, min: 0, default: 0 },
    lastReadAt: { type: Date, default: null },
    lastVisitedAt: { type: Date, default: null },
    isPinned: { type: Boolean, default: false },
    isMuted: { type: Boolean, default: false },
  },
  {
    strict: true,
    timestamps: true,
  },
);

teamDiscussionMemberStateSchema.index({ threadId: 1, userId: 1 }, { unique: true });
teamDiscussionMemberStateSchema.index({ userId: 1, unreadCount: -1, updatedAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.TeamDiscussionMemberState) {
  delete mongoose.models.TeamDiscussionMemberState;
}

const TeamDiscussionMemberStateModel =
  mongoose.models.TeamDiscussionMemberState ||
  mongoose.model("TeamDiscussionMemberState", teamDiscussionMemberStateSchema);

export default TeamDiscussionMemberStateModel;
