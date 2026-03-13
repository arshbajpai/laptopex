import mongoose from "mongoose";
import { USER_ROLES, USER_STATUS } from "../config/model-constants";
import {
  getDefaultPermissionsForRole,
  normalizeRoleId,
  normalizeUserStatus,
  toRoleMetadata,
} from "../config/user-access";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: USER_ROLES,
      default: "buyer",
      index: true,
    },
    roleId: { type: String, trim: true, default: "" },
    roleName: { type: String, trim: true, default: "" },
    accessRoleId: { type: String, trim: true, default: "" },
    accessRoleName: { type: String, trim: true, default: "" },
    permissions: { type: [String], default: [] },
    mobileNumber: { type: String, trim: true, default: "" },
    whatsappNumber: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true },
    profilePicture: { type: String, trim: true, default: "" },
    googleId: { type: String, trim: true, default: "" },
    loginType: {
      type: String,
      enum: ["password", "google"],
      default: "password",
      index: true,
    },
    lastLoginAt: { type: Date, default: null },
    emailVerifiedAt: { type: Date, default: null },
    emailVerificationOtpHash: { type: String, trim: true, default: "" },
    emailVerificationOtpExpiresAt: { type: Date, default: null },
    emailVerificationOtpSentAt: { type: Date, default: null },
    passwordResetTokenHash: { type: String, trim: true, default: "" },
    passwordResetExpiresAt: { type: Date, default: null },
    status: {
      type: String,
      enum: USER_STATUS,
      default: "active",
      index: true,
    },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    strict: true,
    timestamps: true,
  },
);

userSchema.pre("validate", function syncUserRoleAndStatus() {
  const normalizedRole = normalizeRoleId(this.role || this.roleId) || "buyer";
  this.role = normalizedRole;

  const roleMeta = toRoleMetadata(normalizedRole);
  this.roleId = roleMeta.roleId || normalizedRole;
  this.roleName = this.roleName || roleMeta.roleName || normalizedRole;
  this.accessRoleId = this.accessRoleId || this.roleId;
  this.accessRoleName = this.accessRoleName || this.roleName;

  if (!Array.isArray(this.permissions) || this.permissions.length === 0) {
    this.permissions = getDefaultPermissionsForRole(normalizedRole);
  }

  const derivedStatus = normalizeUserStatus(
    this.status || (this.isActive === false ? "inactive" : "active"),
    "active",
  );
  this.status = derivedStatus;
  this.isActive = derivedStatus === "active";

  if (!this.mobileNumber && this.phone) {
    this.mobileNumber = String(this.phone || "").trim();
  }
  if (!this.phone && this.mobileNumber) {
    this.phone = String(this.mobileNumber || "").trim();
  }

});

userSchema.index({ role: 1, status: 1 });
userSchema.index({ roleId: 1, status: 1 });
userSchema.index({ phone: 1 }, { sparse: true });
userSchema.index({ mobileNumber: 1 }, { sparse: true });
userSchema.index({ googleId: 1 }, { sparse: true });
userSchema.index({ emailVerifiedAt: 1 });
userSchema.index({ passwordResetExpiresAt: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.User) {
  delete mongoose.models.User;
}

const UserModel = mongoose.models.User || mongoose.model("User", userSchema);
export default UserModel;
