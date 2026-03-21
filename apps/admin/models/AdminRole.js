import mongoose from "mongoose";
import { CREATABLE_ADMIN_ROLE_IDS } from "../config/user-access";

const rolePermissionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    canView: { type: Boolean, default: false },
    canEdit: { type: Boolean, default: false },
  },
  { _id: false, strict: true },
);

const adminRoleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    key: { type: String, required: true, trim: true, lowercase: true, unique: true, index: true },
    description: { type: String, trim: true, default: "" },
    baseRole: {
      type: String,
      enum: CREATABLE_ADMIN_ROLE_IDS,
      required: true,
      default: "sales",
      index: true,
    },
    permissions: {
      type: [rolePermissionSchema],
      default: [],
    },
    isSystem: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    strict: true,
    timestamps: true,
  },
);

adminRoleSchema.index({ isActive: 1, name: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.AdminRole) {
  delete mongoose.models.AdminRole;
}

const AdminRoleModel = mongoose.models.AdminRole || mongoose.model("AdminRole", adminRoleSchema);
export default AdminRoleModel;
