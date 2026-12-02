const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  type: { type: String, required: true, maxlength: 50 },
  message: { type: String, required: true, maxlength: 240 },
  targetType: { type: String, enum: ["issue", "pull_request", "discussion", "repository", "user"], default: "repository" },
  targetId: { type: mongoose.Schema.Types.ObjectId, default: null },
  readAt: { type: Date, default: null },
}, { timestamps: true });
notificationSchema.index({ recipient: 1, createdAt: -1 });
module.exports = mongoose.model("Notification", notificationSchema);
