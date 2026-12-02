const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, select: false },
  isEmailVerified: { type: Boolean, default: false },
  emailVerificationHash: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  passwordResetHash: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
