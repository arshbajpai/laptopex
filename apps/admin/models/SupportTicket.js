import mongoose from "mongoose";

export const SUPPORT_TICKET_STATUS = [
  "new",
  "open",
  "pending_customer",
  "pending_agent",
  "resolved",
  "closed",
];

export const SUPPORT_TICKET_PRIORITY = ["low", "medium", "high", "urgent"];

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

const replySchema = new mongoose.Schema(
  {
    conversationType: {
      type: String,
      enum: ["client", "internal"],
      default: "client",
      index: true,
    },
    authorType: {
      type: String,
      enum: ["customer", "agent", "system"],
      default: "customer",
      index: true,
    },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    authorName: { type: String, trim: true, default: "" },
    authorEmail: { type: String, trim: true, lowercase: true, default: "" },
    message: { type: String, trim: true, required: true },
    ticketStatus: {
      type: String,
      enum: SUPPORT_TICKET_STATUS,
      default: "new",
      index: true,
    },
    nextFollowUpAt: { type: Date, default: null },
    nextFollowUpMode: { type: String, trim: true, default: "" },
    nextFollowUpAction: { type: String, trim: true, default: "" },
    attachments: { type: [attachmentSchema], default: [] },
    source: { type: String, trim: true, default: "website" },
    ipAddress: { type: String, trim: true, default: "" },
  },
  {
    strict: true,
    timestamps: true,
  },
);

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true },
    email: { type: String, trim: true, lowercase: true, required: true, index: true },
    mobile: { type: String, trim: true, default: "" },
    company: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "", index: true },
    state: { type: String, trim: true, default: "", index: true },
    pincode: { type: String, trim: true, default: "", index: true },
    address: { type: String, trim: true, default: "" },
  },
  { _id: false, strict: true },
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, trim: true, required: true, unique: true, index: true },
    source: {
      type: String,
      enum: ["website", "admin", "wordpress_import"],
      default: "website",
      index: true,
    },
    status: {
      type: String,
      enum: SUPPORT_TICKET_STATUS,
      default: "new",
      index: true,
    },
    priority: {
      type: String,
      enum: SUPPORT_TICKET_PRIORITY,
      default: "medium",
      index: true,
    },
    subject: { type: String, trim: true, required: true },
    description: { type: String, trim: true, default: "" },
    issueCategory: { type: String, trim: true, default: "other-support", index: true },
    orderNumber: { type: String, trim: true, default: "" },
    customer: { type: customerSchema, required: true },
    rfid: { type: String, trim: true, default: "", index: true },
    pageUrl: { type: String, trim: true, default: "" },
    ipAddress: { type: String, trim: true, default: "" },
    assignedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedUserName: { type: String, trim: true, default: "" },
    assignedUserEmail: { type: String, trim: true, lowercase: true, default: "" },
    assignedUserPhone: { type: String, trim: true, default: "" },
    attachments: { type: [attachmentSchema], default: [] },
    replies: { type: [replySchema], default: [] },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    closedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    lastReplyAt: { type: Date, default: null, index: true },
    lastCustomerReplyAt: { type: Date, default: null },
    lastAgentReplyAt: { type: Date, default: null },
    unreadForCustomer: { type: Boolean, default: false },
    unreadForAgent: { type: Boolean, default: true },
    importedFromWordpress: {
      type: new mongoose.Schema(
        {
          wpPostId: { type: Number, default: 0 },
          wpCustomerId: { type: Number, default: 0 },
          wpTicketNumber: { type: String, trim: true, default: "" },
          wpTicketKey: { type: String, trim: true, default: "" },
        },
        { _id: false, strict: true },
      ),
      default: () => ({}),
    },
  },
  {
    strict: true,
    timestamps: true,
  },
);

supportTicketSchema.index({ status: 1, priority: 1, createdAt: -1 });
supportTicketSchema.index({ "customer.email": 1, createdAt: -1 });
supportTicketSchema.index({ "customer.city": 1, "customer.state": 1, createdAt: -1 });
supportTicketSchema.index({ assignedUserId: 1, status: 1, createdAt: -1 });
supportTicketSchema.index({ issueCategory: 1, createdAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.SupportTicket) {
  delete mongoose.models.SupportTicket;
}

const SupportTicketModel =
  mongoose.models.SupportTicket || mongoose.model("SupportTicket", supportTicketSchema);
export default SupportTicketModel;
