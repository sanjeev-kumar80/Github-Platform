const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema({ actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }, action: { type: String, required: true }, targetType: { type: String, default: "platform" }, targetId: { type: mongoose.Schema.Types.ObjectId, default: null }, details: { type: String, maxlength: 1000, default: "" } }, { timestamps: true });
auditLogSchema.index({ createdAt: -1 });
module.exports = mongoose.model("AuditLog", auditLogSchema);
