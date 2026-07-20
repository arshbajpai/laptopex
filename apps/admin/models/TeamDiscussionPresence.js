import mongoose from "mongoose";

const teamDiscussionPresenceSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    userName: { type: String, trim: true, default: "" },
    lastActiveAt: { type: Date, default: Date.now, index: true },
    isOnline: { type: Boolean, default: true, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

teamDiscussionPresenceSchema.index({ isOnline: 1, lastActiveAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.TeamDiscussionPresence) {
  delete mongoose.models.TeamDiscussionPresence;
}

const TeamDiscussionPresenceModel =
  mongoose.models.TeamDiscussionPresence ||
  mongoose.model("TeamDiscussionPresence", teamDiscussionPresenceSchema);

export default TeamDiscussionPresenceModel;
