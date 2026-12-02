const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  username: { type: String, unique: true, sparse: true, lowercase: true, trim: true, minlength: 3, maxlength: 30, match: /^[a-z0-9-]+$/ },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, select: false },
  isEmailVerified: { type: Boolean, default: false },
  emailVerificationHash: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  passwordResetHash: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  role: { type: String, enum: ["user", "admin"], default: "user", index: true },
  bio: { type: String, trim: true, maxlength: 300, default: "" },
  website: { type: String, trim: true, maxlength: 180, default: "" },
  skills: { type: [String], default: [] },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  profileVisibility: { type: String, enum: ["public", "private"], default: "public" },
  showActivity: { type: Boolean, default: true },
  notificationPreferences: { issues: { type: Boolean, default: true }, pullRequests: { type: Boolean, default: true }, discussions: { type: Boolean, default: true }, mentions: { type: Boolean, default: true }, email: { type: Boolean, default: false } },
  sshKeys: [{ label: { type: String, maxlength: 60 }, publicKey: { type: String, maxlength: 8192 }, fingerprint: String, createdAt: { type: Date, default: Date.now } }],
  isSuspended: { type: Boolean, default: false },
  sessionVersion: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
